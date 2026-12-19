import net from "node:net";
const original = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (options?.host !== "127.0.0.1")
    throw Error("Conexão de saída bloqueada no teste");
  return original.apply(this, args);
};
