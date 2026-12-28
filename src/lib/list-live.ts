/**
 * Upozornění na změnu seznamu přes Supabase Realtime (Broadcast). Po kanálu nejdou žádná
 * data, jen zpráva "načti si to znovu", a jeho jméno je náhodné.
 */
export type RealtimeConfig = { url: string; key: string };
export const LIVE_EVENT = "zmena";
export const liveTopic = (channel: string) => `seznam-${channel}`;
export type Live = { close: () => void; joined: () => boolean };

export async function connectLive({ url, key }: RealtimeConfig, channel: string, onChange: () => void): Promise<Live> {
  const { RealtimeClient } = await import("@supabase/realtime-js");
  const client = new RealtimeClient(`${url.replace(/^http/, "ws")}/realtime/v1`, { params: { apikey: key } });
  let joined = false;
  const room = client.channel(liveTopic(channel));
  room.on("broadcast", { event: LIVE_EVENT }, onChange).subscribe((status) => {
    joined = status === "SUBSCRIBED";
  });
  return {
    close: () => {
      void client.removeAllChannels();
      void client.disconnect();
    },
    joined: () => joined,
  };
}
