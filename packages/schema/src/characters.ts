export type CharacterId =
  | 'medic'
  | 'magician'
  | 'spy'
  | 'thief'
  | 'guardian'
  | 'pyro';

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  avatar: string;
  title: string;
  skillName: string;
  skillDescription: string;
  requiresTarget: boolean;
}

export const CHARACTERS: CharacterDefinition[] = [
  {
    id: 'medic',
    name: 'Bác Sĩ Gỡ Mìn',
    avatar: '🩺',
    title: 'Chuyên gia soi mạch',
    skillName: 'Kiểm Tra Mạch',
    skillDescription: 'Xem bí mật 2 lá trên cùng chồng bài bốc (hồi chiêu 2 lượt).',
    requiresTarget: false,
  },
  {
    id: 'magician',
    name: 'Ảo Thuật Gia',
    avatar: '🎩',
    title: 'Bậc thầy đảo bài',
    skillName: 'Tráo Bài Thần Tốc',
    skillDescription: 'Xáo trộn toàn bộ chồng bài bốc ngay lập tức (hồi chiêu 2 lượt).',
    requiresTarget: false,
  },
  {
    id: 'spy',
    name: 'Đặc Vụ Ngầm',
    avatar: '🕵️',
    title: 'Tình báo bàn chơi',
    skillName: 'Đọc Vị Đối Thủ',
    skillDescription: 'Xem bí mật 2 lá bài ngẫu nhiên trên tay 1 đối thủ (hồi chiêu 2 lượt).',
    requiresTarget: true,
  },
  {
    id: 'thief',
    name: 'Kẻ Cắp Bóng Đêm',
    avatar: '🥷',
    title: 'Nhanh tay lẹ mắt',
    skillName: 'Móc Túi',
    skillDescription: 'Lấy ngẫu nhiên 1 lá bài từ tay 1 người chơi khác (hồi chiêu 2 lượt).',
    requiresTarget: true,
  },
  {
    id: 'guardian',
    name: 'Hộ Vệ Thép',
    avatar: '🛡️',
    title: 'Lá chắn bất tử',
    skillName: 'Khiên Chắn',
    skillDescription: 'Kết thúc lượt ngay lập tức mà không cần bốc bài (hồi chiêu 2 lượt).',
    requiresTarget: false,
  },
  {
    id: 'pyro',
    name: 'Kẻ Đốt Pháo',
    avatar: '🧨',
    title: 'Chuyên gia đẩy họa',
    skillName: 'Đẩy Họa',
    skillDescription: 'Ép người kế tiếp phải đi thêm 1 lượt nữa (hồi chiêu 2 lượt).',
    requiresTarget: false,
  },
];

export type SecretRoleId = 'rescuer' | 'saboteur' | 'detective' | 'survivor';

export interface SecretRoleDefinition {
  id: SecretRoleId;
  name: string;
  icon: string;
  description: string;
  abilityName: string;
  abilityDescription: string;
  requiresTarget: boolean;
}

export const SECRET_ROLES: SecretRoleDefinition[] = [
  {
    id: 'rescuer',
    name: 'Người Cứu Hộ',
    icon: '🚑',
    description: 'Âm thầm bảo toàn mạng sống bằng bộ dụng cụ dự phòng.',
    abilityName: 'Tiếp Tế Gỡ Bom',
    abilityDescription: '1 lần/ván: Tạo ngay 1 lá Kìm Gỡ Bom vào tay bạn.',
    requiresTarget: false,
  },
  {
    id: 'saboteur',
    name: 'Kẻ Phá Bĩnh',
    icon: '😈',
    description: 'Gây nhiễu tâm lý đối thủ bằng bom giả và xáo trộn.',
    abilityName: 'Cài Bẫy Bluff',
    abilityDescription: '1 lần/ván: Xáo chồng bài và nhét 1 Bom Giả lên đầu chồng bài.',
    requiresTarget: false,
  },
  {
    id: 'detective',
    name: 'Thám Tử Ngầm',
    icon: '🔎',
    description: 'Nắm thóp vai trò thực sự của đối thủ trên bàn.',
    abilityName: 'Vạch Trần Vai',
    abilityDescription: '1 lần/ván: Soi bí mật Vai ngầm của 1 người chơi bất kỳ.',
    requiresTarget: true,
  },
  {
    id: 'survivor',
    name: 'Kẻ Sống Sót',
    icon: '🏕️',
    description: 'Luôn tìm ra lối thoát trong tình huống ngặt nghèo.',
    abilityName: 'Rút Lui An Toàn',
    abilityDescription: '1 lần/ván: Bỏ qua lượt bốc bài và nhận thêm 1 lá thường từ chồng bỏ.',
    requiresTarget: false,
  },
];
