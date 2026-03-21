declare module "whisper-node" {
  interface WhisperResult {
    speech: string;
  }
  function whisper(
    filePath: string,
    options?: Record<string, unknown>
  ): Promise<WhisperResult[]>;
  export default whisper;
}
