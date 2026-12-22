// Cloudflare Email Worker "glimbmail-receiver": receives mail for Glimb Mail's own domains
// (Email Routing catch-all) and hands the raw message, signed, to the Glimb Mail API.
// Bindings: SIGNING_KEY (secret, Ed25519 PKCS#8 base64), ENDPOINTS (comma-separated URLs).
const MAX_BYTES = 1000000;

const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
const fromBase64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const toBase64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));

export default {
  async email(message, env) {
    if (message.rawSize > MAX_BYTES) {
      message.setReject("Message too large");
      return;
    }
    const raw = await new Response(message.raw).arrayBuffer();
    const recipient = message.to.toLowerCase();
    const sender = message.from || "";
    const timestamp = String(Date.now());
    const digest = hex(await crypto.subtle.digest("SHA-256", raw));
    const key = await crypto.subtle.importKey(
      "pkcs8",
      fromBase64(env.SIGNING_KEY),
      { name: "Ed25519" },
      false,
      ["sign"],
    );
    const signature = await crypto.subtle.sign(
      { name: "Ed25519" },
      key,
      new TextEncoder().encode(`${timestamp}\n${recipient}\n${sender}\n${digest}`),
    );
    const headers = {
      "Content-Type": "application/octet-stream",
      "X-Glimb-Timestamp": timestamp,
      "X-Glimb-Recipient": encodeURIComponent(recipient),
      "X-Glimb-Sender": encodeURIComponent(sender),
      "X-Glimb-Signature": toBase64(signature),
    };
    // The first endpoint that accepts the message wins; the next one is only a fallback.
    for (const url of env.ENDPOINTS.split(",")) {
      let response;
      try {
        response = await fetch(url.trim(), { method: "POST", headers, body: raw });
      } catch {
        continue;
      }
      if (response.ok) return;
      if (response.status === 422 || response.status === 413) {
        message.setReject("Address not accepted");
        return;
      }
    }
    throw new Error("Glimb Mail is unavailable");
  },
};
