export interface FacebookPage {
  id: string;
  name: string;
  category: string;
  accessToken: string;
  followersCount?: number;
}

export type PlacementType = 'feed' | 'reels' | 'both';

export type CtaType =
  | 'NONE'
  | 'LEARN_MORE'
  | 'SHOP_NOW'
  | 'SIGN_UP'
  | 'MESSAGE_PAGE'
  | 'CONTACT_US'
  | 'WATCH_MORE'
  | 'BOOK_NOW';

export interface CtaOption {
  value: CtaType;
  label: string;
  fbLabel: string;
  placeholder: string;
  requiresUrl: boolean;
}

export const CTA_OPTIONS: CtaOption[] = [
  {
    value: 'NONE',
    label: 'Không gắn nút',
    fbLabel: '',
    placeholder: '',
    requiresUrl: false,
  },
  {
    value: 'LEARN_MORE',
    label: 'Tìm hiểu thêm',
    fbLabel: 'Tìm hiểu thêm',
    placeholder: 'https://example.com/san-pham',
    requiresUrl: true,
  },
  {
    value: 'SHOP_NOW',
    label: 'Mua ngay',
    fbLabel: 'Mua ngay',
    placeholder: 'https://example.com/dat-hang',
    requiresUrl: true,
  },
  {
    value: 'MESSAGE_PAGE',
    label: 'Nhắn tin (Messenger)',
    fbLabel: 'Gửi tin nhắn',
    placeholder: 'Để trống để tự động dùng Messenger của từng Page',
    requiresUrl: false,
  },
  {
    value: 'SIGN_UP',
    label: 'Đăng ký',
    fbLabel: 'Đăng ký',
    placeholder: 'https://example.com/dang-ky',
    requiresUrl: true,
  },
  {
    value: 'CONTACT_US',
    label: 'Liên hệ ngay',
    fbLabel: 'Liên hệ ngay',
    placeholder: 'https://example.com/lien-he',
    requiresUrl: true,
  },
  {
    value: 'WATCH_MORE',
    label: 'Xem thêm',
    fbLabel: 'Xem thêm',
    placeholder: 'https://example.com/video',
    requiresUrl: true,
  },
  {
    value: 'BOOK_NOW',
    label: 'Đặt ngay',
    fbLabel: 'Đặt ngay',
    placeholder: 'https://example.com/dat-lich',
    requiresUrl: true,
  },
];

export interface PublishPayload {
  content: string;
  videoUrl: string;
  videoFile: File | null;
  placement: PlacementType;
  ctaType: CtaType;
  ctaLink: string;
}

export interface PagePublishResult {
  pageId: string;
  pageName: string;
  placement: 'feed' | 'reels';
  status: 'pending' | 'publishing' | 'success' | 'error';
  postId?: string;
  errorMessage?: string;
}

export interface PublishHistoryItem {
  id: string;
  createdAt: string;
  content: string;
  placement: PlacementType;
  ctaType: CtaType;
  ctaLink: string;
  videoName: string;
  results: PagePublishResult[];
}
