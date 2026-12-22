import type { TranscriptionLanguage, TranscriptionResult, TranscriptionProgress, TranscriptionModelId } from "@/transcription/types";

function wavFromSamples(samples: Float32Array): Blob {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const str = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  str(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE"); str(12, "fmt "); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  str(36, "data"); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(v * (v < 0 ? 32768 : 32767)), true);
  }
  return new Blob([bytes], { type: "audio/wav" });
}

class TranscriptionService {
  private controller: AbortController | null = null;
  async transcribe({ audioData, language = "auto", translate = false, onProgress }: {
    audioData: Float32Array; language?: TranscriptionLanguage; modelId?: TranscriptionModelId; translate?: boolean;
    onProgress?: (progress: TranscriptionProgress) => void;
  }): Promise<TranscriptionResult> {
    const controller = new AbortController();
    this.controller = controller;
    onProgress?.({ status: "transcribing", progress: 0, message: "Running local speech recognition..." });
    try {
      const response = await fetch("/api/transcribe?language=" + encodeURIComponent(language) + (translate ? "&translate=1" : ""), {
        method: "POST", body: wavFromSamples(audioData), signal: controller.signal,
        headers: { "Content-Type": "audio/wav" },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Local speech recognition failed.");
      onProgress?.({ status: "complete", progress: 100 });
      return result as TranscriptionResult;
    } finally { if (this.controller === controller) this.controller = null; }
  }
  cancel() { this.controller?.abort(); }
  terminate() { this.cancel(); }
}

export const transcriptionService = new TranscriptionService();
