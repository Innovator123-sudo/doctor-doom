import type { TryOnProvider } from './types';

/**
 * Adapter stub for a hosted virtual try-on provider (IDM-VTON, FASHN, or your own
 * inference endpoint). The local pipeline is the default and fully offline. Set
 * NEXT_PUBLIC_TRYON_ENDPOINT and instantiate this provider to switch.
 */
export class CloudTryOnProvider implements TryOnProvider {
  id = 'cloud-tryon';
  label = 'SNAPSTYLE Cloud Atelier';
  description = 'A hosted diffusion try-on pipeline with a local fallback.';
  private endpoint: string;

  constructor(endpoint = process.env.NEXT_PUBLIC_TRYON_ENDPOINT ?? '') {
    this.endpoint = endpoint;
  }

  isAvailable() {
    return Boolean(this.endpoint);
  }

  async preload() {
    if (!this.endpoint) return;
    try {
      await fetch(this.endpoint, { method: 'HEAD', mode: 'cors' });
    } catch {
      // A failed warm-up is non-fatal — process() will report a friendly error.
    }
  }

  async process(
    request: Parameters<TryOnProvider['process']>[0],
    onProgress: Parameters<TryOnProvider['process']>[1],
  ) {
    if (!this.endpoint) {
      throw new Error('Cloud try-on is not configured.');
    }
    onProgress({ progress: 10, stage: 'reading', label: 'Sending your portrait to the cloud atelier…' });
    const form = new FormData();
    const sourceBlob = await fetch(request.image).then((response) => response.blob());
    form.append('image', sourceBlob, 'portrait.jpg');
    form.append(
      'look',
      JSON.stringify(
        request.layers.map((layer) => ({
          garmentId: layer.garmentId,
          color: layer.color,
        })),
      ),
    );
    form.append('fit', JSON.stringify(request.fit ?? null));
    const response = await fetch(this.endpoint, {
      method: 'POST',
      body: form,
      signal: request.signal,
    });
    if (!response.ok) {
      throw new Error(`Cloud try-on returned ${response.status}. Using local draping instead.`);
    }
    onProgress({ progress: 92, stage: 'finishing', label: 'Polishing the final light…' });
    const data = (await response.json()) as {
      image: string;
      facePoint?: { x: number; y: number };
      mode?: 'photoreal' | 'stylized' | 'tint';
      notes?: string;
    };
    return {
      image: data.image,
      mode: data.mode ?? ('photoreal' as const),
      notes: data.notes ?? 'Draped by the cloud atelier.',
      facePoint: data.facePoint ?? { x: 0.5, y: 0.32 },
      zoneBoxes: {},
      detection: { found: true, multiple: false, confidence: 0.92, numberOfPeople: 1 },
      provider: this.label,
      processingMs: 1,
    };
  }
}

export const cloudTryOnProvider = new CloudTryOnProvider();
