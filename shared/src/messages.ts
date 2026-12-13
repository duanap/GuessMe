import type { Settings } from './protocol.js'
export const defaults: Settings = { capacity: 4, rounds: 3, turnSeconds: 45 }
export const errors = {
  INVALID_PAYLOAD: '请检查输入内容和长度',
  NOT_AUTHENTICATED: '请先进入房间',
  INVALID_SESSION: '座位凭证已失效，请重新加入',
  ROOM_NOT_FOUND: '房间不存在或已失效，服务重启会清空房间',
  ROOM_FULL: '房间已满',
  ROOM_IN_PROGRESS: '游戏已开始，请等房间返回大厅',
  NOT_HOST: '只有房主可以操作',
  NOT_READY: '至少需要两人，所有人在线且准备后才能开始',
  INVALID_PHASE: '当前阶段无法操作',
  NOT_YOUR_TURN: '还没轮到你',
  STALE_ACTION: '回合或对局已更新',
  DUPLICATE_ACTION: '请求编号重复',
  INVALID_CARD: '请选择本轮候选牌',
  ALREADY_FINISHED: '你已结束本轮',
  RATE_LIMITED: '操作太快，请稍后重试',
  ROOM_CLOSED: '房间已失效，服务重启会清空对局',
  INTERNAL_ERROR: '操作失败，请稍后再试',
}
