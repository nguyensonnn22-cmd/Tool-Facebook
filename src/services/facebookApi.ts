import { FacebookPage, PublishPayload } from '../types';

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';

async function safeJson(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { error: { message: text } };
  }
}

export async function fetchManagedPages(userAccessToken: string): Promise<FacebookPage[]> {
  const cleanToken = userAccessToken.trim();
  if (!cleanToken) {
    throw new Error('Vui lòng nhập User Access Token.');
  }

  const url = `${GRAPH_API_BASE}/me/accounts?fields=id,name,category,access_token,fan_count&limit=100&access_token=${encodeURIComponent(cleanToken)}`;
  const res = await fetch(url);
  const data = await res.json();

  if (!res.ok || data.error) {
    throw new Error(data.error?.message || 'Không thể lấy danh sách Fanpage từ Facebook Graph API.');
  }

  if (!Array.isArray(data.data) || data.data.length === 0) {
    throw new Error('Token hợp lệ nhưng không tìm thấy Fanpage nào bạn có quyền quản lý.');
  }

  return data.data.map((item: any) => ({
    id: item.id,
    name: item.name,
    category: item.category || 'Fanpage',
    accessToken: item.access_token,
    followersCount: typeof item.fan_count === 'number' ? item.fan_count : undefined,
  }));
}

export async function publishFeedVideo(
  page: FacebookPage,
  payload: PublishPayload
): Promise<{ id: string }> {
  const endpoint = `${GRAPH_API_BASE}/${page.id}/videos`;
  const formData = new FormData();
  formData.append('access_token', page.accessToken);
  formData.append('description', payload.content);

  if (payload.videoFile) {
    formData.append('source', payload.videoFile);
  } else if (payload.videoUrl.trim()) {
    formData.append('file_url', payload.videoUrl.trim());
  } else {
    throw new Error('Thiếu video (file hoặc URL) để đăng lên Bảng tin.');
  }

  const resolvedCtaLink =
    payload.ctaLink.trim() ||
    (payload.ctaType === 'MESSAGE_PAGE' ? `https://m.me/${page.id}` : '');

  if (payload.ctaType !== 'NONE' && resolvedCtaLink) {
    formData.append(
      'call_to_action',
      JSON.stringify({
        type: payload.ctaType,
        value: { link: resolvedCtaLink },
      })
    );
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });

  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error?.message || `Lỗi đăng Feed lên ${page.name}`);
  }

  return { id: data.id };
}

export async function publishReelVideo(
  page: FacebookPage,
  payload: PublishPayload
): Promise<{ id: string }> {
  // Step 1: Initialize Reels upload session
  const initEndpoint = `${GRAPH_API_BASE}/${page.id}/video_reels`;
  const initRes = await fetch(initEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      upload_phase: 'start',
      access_token: page.accessToken,
    }),
  });

  const initData = await initRes.json();
  if (!initRes.ok || initData.error || !initData.video_id) {
    throw new Error(initData.error?.message || `Không thể khởi tạo phiên đăng Reels cho ${page.name}`);
  }

  const videoId = initData.video_id;
  const uploadUrl = initData.upload_url || `https://rupload.facebook.com/video-upload/v21.0/${videoId}`;

  // Step 2: Upload binary in 4MB chunks (avoids 413 Request Entity Too Large) or file_url
  if (payload.videoFile) {
    const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB per chunk
    const totalSize = payload.videoFile.size;
    let offset = 0;

    while (offset < totalSize) {
      const chunk = payload.videoFile.slice(offset, offset + CHUNK_SIZE);
      const uploadRes = await fetch('/api/facebook/upload-reel', {
        method: 'POST',
        headers: {
          'x-fb-upload-url': uploadUrl,
          'x-fb-access-token': page.accessToken,
          'x-fb-file-size': String(totalSize),
          'x-fb-offset': String(offset),
          'Content-Type': 'application/octet-stream',
        },
        body: chunk,
      });

      const uploadData = await safeJson(uploadRes);
      if (!uploadRes.ok || uploadData.error) {
        throw new Error(uploadData.error?.message || `Lỗi tải video Reels lên ${page.name}`);
      }
      offset += chunk.size;
    }
  } else if (payload.videoUrl.trim()) {
    const uploadRes = await fetch('/api/facebook/upload-reel', {
      method: 'POST',
      headers: {
        'x-fb-upload-url': uploadUrl,
        'x-fb-access-token': page.accessToken,
        'x-fb-file-url': payload.videoUrl.trim(),
      },
    });

    const uploadData = await safeJson(uploadRes);
    if (!uploadRes.ok || uploadData.error) {
      throw new Error(uploadData.error?.message || `Lỗi tải video Reels lên ${page.name}`);
    }
  } else {
    throw new Error('Thiếu video để đăng Reels.');
  }

  // Step 3: Finish & Publish Reels
  const finishBody: Record<string, any> = {
    upload_phase: 'finish',
    video_id: videoId,
    video_state: 'PUBLISHED',
    description: payload.content,
    access_token: page.accessToken,
  };

  const resolvedCtaLink =
    payload.ctaLink.trim() ||
    (payload.ctaType === 'MESSAGE_PAGE' ? `https://m.me/${page.id}` : '');

  if (payload.ctaType !== 'NONE' && resolvedCtaLink) {
    finishBody.call_to_action = {
      type: payload.ctaType,
      value: { link: resolvedCtaLink },
    };
  }

  const finishRes = await fetch(initEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(finishBody),
  });

  const finishData = await finishRes.json();
  if (!finishRes.ok || finishData.error) {
    throw new Error(finishData.error?.message || `Lỗi xuất bản Reels trên ${page.name}`);
  }

  return { id: videoId };
}
