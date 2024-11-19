export enum Gender {
  MALE = 0,    // 男
  FEMALE = 1,  // 女
}

export enum RelationType {
  FATHER_SON = 0,  // 父子关系（子指向父）
  SPOUSE = 1,      // 夫妻关系
  BROTHER = 2,     // 兄弟关系（弟指向兄）
  SISTER = 3,      // 姐妹关系（妹指向姐）
  OTHER = 4,       // 其他关系
}

export interface Person {
  identifier: string;     // 唯一标识符
  lastName: string;       // 姓
  firstName: string;      // 名
  treeId: string;        // 家族
  gender: Gender;        // 性别
  birthDate: string;     // 出生日期
  deathDate?: string;    // 死亡日期
  signature?: string;    // 个性签名
  biography?: string;    // 个人简介
  burialPlace?: string;  // 埋葬地
}

// 用于存储的关系模型
export interface Relationship {
  id: number;           // 唯一标识符
  fromId: number;       // 发起关系的人物ID（子/弟/妹）
  toId: number;        // 关系指向的人物ID（父/兄/姐）
  relationType: RelationType; // 关系类型
}

// 用于展示的树节点结构
export interface TreeNode {
  person: Person;        // 当前节点人物
  children?: TreeNode[]; // 子节点
  spouses?: TreeNode[];  // 配偶节点
  siblings?: TreeNode[]; // 兄弟姐妹节点
}

export interface Tree {
  identifier: string;    // 唯一标识符
  name: string;         // 家族名
  rootNode: TreeNode;   // 根节点（始祖）
  description?: string; // 家族描述
  history?: string;    // 家族历史
}

// 用于在关系数据和树结构之间转换的工具类型
export interface FamilyData {
  persons: Person[];          // 所有人物列表
  relationships: Relationship[]; // 所有关系列表
}
