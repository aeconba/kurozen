import { createServer } from "node:net";

/**
 * A tiny SMTP server for local tests: speaks just enough of the protocol (EHLO, AUTH LOGIN, MAIL, RCPT, DATA,
 * QUIT) for the PHP mailer, keeps every message in memory and never relays anything. Plain TCP only.
 */
export const startFakeSmtp = (port = 2525) =>
  new Promise((resolve, reject) => {
    const messages = [];
    const sockets = new Set();
    const server = createServer((socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
      // A client that hangs up without QUIT (or a reset while the test closes the server) is not a test failure.
      socket.on("error", () => sockets.delete(socket));
      socket.setEncoding("latin1");
      const reply = (line) => socket.write(`${line}\r\n`);
      let buffer = "";
      let state = "command";
      let authStep = 0;
      let authUser = "";
      let current = { from: "", to: [], auth: null, data: "" };
      let auth = null;
      reply("220 fake-smtp ready");
      socket.on("data", (chunk) => {
        buffer += chunk;
        while (buffer.length > 0) {
          if (state === "data") {
            const end = buffer.indexOf("\r\n.\r\n");
            if (end === -1) return;
            current.data = Buffer.from(buffer.slice(0, end), "latin1").toString("utf8").replace(/^\.\./gm, ".");
            buffer = buffer.slice(end + 5);
            messages.push({ ...current, auth });
            current = { from: "", to: [], auth: null, data: "" };
            state = "command";
            reply("250 queued");
            continue;
          }
          const newline = buffer.indexOf("\r\n");
          if (newline === -1) return;
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 2);
          if (state === "auth") {
            const decoded = Buffer.from(line, "base64").toString("utf8");
            if (authStep === 1) {
              authUser = decoded;
              authStep = 2;
              reply("334 UGFzc3dvcmQ6");
            } else {
              auth = `${authUser}:${decoded}`;
              state = "command";
              reply("235 authenticated");
            }
            continue;
          }
          const verb = line.slice(0, 4).toUpperCase();
          if (verb === "EHLO" || verb === "HELO") {
            socket.write("250-fake-smtp\r\n250-AUTH LOGIN\r\n250 OK\r\n");
          } else if (line.toUpperCase() === "AUTH LOGIN") {
            state = "auth";
            authStep = 1;
            reply("334 VXNlcm5hbWU6");
          } else if (verb === "MAIL") {
            current.from = line.match(/<([^>]*)>/)?.[1] ?? "";
            reply("250 OK");
          } else if (verb === "RCPT") {
            current.to.push(line.match(/<([^>]*)>/)?.[1] ?? "");
            reply("250 OK");
          } else if (verb === "DATA") {
            state = "data";
            reply("354 end with <CRLF>.<CRLF>");
          } else if (verb === "QUIT") {
            reply("221 bye");
            socket.end();
          } else if (verb === "RSET" || verb === "NOOP") {
            reply("250 OK");
          } else {
            reply("502 not implemented");
          }
        }
      });
    });
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () =>
      resolve({
        messages,
        close: () =>
          new Promise((done) => {
            for (const socket of sockets) socket.destroy();
            server.close(() => done());
          }),
      }),
    );
  });

/** Header block of a raw message (before the first blank line). */
export const headersOf = (raw) => raw.split(/\r?\n\r?\n/)[0];

/** Decoded Subject header (RFC 2047 base64 or plain). */
export const decodeSubject = (raw) => {
  const match = headersOf(raw).match(/^Subject: (.*(?:\r?\n[ \t].*)*)/m);
  if (!match) return "";
  return match[1]
    .replace(/\r?\n[ \t]/g, "")
    .replace(/=\?UTF-8\?B\?([^?]*)\?=\s*/gi, (_, b64) => Buffer.from(b64, "base64").toString("utf8"))
    .trim();
};

/** Text and HTML parts of a message, base64 decoded. */
export const decodeParts = (raw) => {
  const parts = { text: "", html: "" };
  const boundary = headersOf(raw).match(/boundary="([^"]+)"/)?.[1];
  const chunks = boundary ? raw.split(`--${boundary}`).slice(1, -1) : [raw];
  for (const chunk of chunks) {
    const [head, ...rest] = chunk.replace(/^\r?\n/, "").split(/\r?\n\r?\n/);
    const body = rest.join("\n\n");
    const decoded = /base64/i.test(head) ? Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8") : body;
    if (/text\/html/i.test(head)) parts.html = decoded;
    else if (/text\/plain/i.test(head)) parts.text = decoded;
  }
  return parts;
};
