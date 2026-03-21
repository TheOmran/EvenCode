const logEl = document.createElement("pre");
logEl.style.cssText =
  "color:#0f0;background:#000;padding:8px;font-size:12px;white-space:pre-wrap;word-break:break-all;max-height:100vh;overflow:auto;";
document.body.appendChild(logEl);

export function log(msg: string): void {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  logEl.textContent += line + "\n";
  logEl.scrollTop = logEl.scrollHeight;
}
