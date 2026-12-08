import webpush from "web-push";

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT ?? "mailto:admin@juridicoonline.com.br",
  process.env.VAPID_PUBLIC_KEY ?? "",
  process.env.VAPID_PRIVATE_KEY ?? ""
);

export { webpush };

export interface PushPayload {
  /** ID da notificação no banco — usado como `tag` no SW para deduplicar com o polling */
  id?: string;
  title: string;
  body: string;
  url?: string;
  /** URL relativa do ícone da empresa (ex: /api/pwa/icon?slug=almeida&size=192) */
  icon?: string;
}

export async function sendPushNotification(
  endpoint: string,
  p256dh: string,
  auth: string,
  payload: PushPayload
): Promise<boolean> {
  const shortEndpoint = endpoint.slice(-30);
  try {
    const result = await webpush.sendNotification(
      { endpoint, keys: { p256dh, auth } },
      JSON.stringify(payload)
    );
    console.log(`[Push] ✓ Enviado para ...${shortEndpoint} — status ${result.statusCode}`);
    return true;
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode;
    const body = (err as { body?: string }).body;
    if (status === 410 || status === 404) {
      console.warn(`[Push] Assinatura expirada (${status}) para ...${shortEndpoint} — removendo.`);
      return false;
    }
    console.error(`[Push] ✗ Erro ${status ?? "?"} para ...${shortEndpoint}:`, body ?? err);
    return false;
  }
}
