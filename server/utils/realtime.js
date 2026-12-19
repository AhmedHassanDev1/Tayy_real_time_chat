// Holds the Socket.IO server so services can emit without importing the app.
// Every socket joins "user:<id>" and "session:<sid>"; clients cannot join rooms themselves.
let io

export const setIo = server => { io = server }

export function toUsers(userIds, event, payload) {
  if (io && userIds.length) io.to(userIds.map(id => `user:${id}`)).emit(event, payload)
}

export function disconnectSession(sid) {
  io?.in(`session:${sid}`).disconnectSockets(true)
}
