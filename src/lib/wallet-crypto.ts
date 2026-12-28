import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { walletItemSchema, type WalletItem } from "./schemas";

/** Šifra peněženky v účtu. Klíč je jen v proměnné WALLET_SECRET na serveru, v databázi nikdy. */
export function createWalletCrypto(secret: string | undefined) {
  if (!secret || secret.length < 32) return null;
  const key = Buffer.from(hkdfSync("sha256", secret, "kosik", "wallet-v1", 32));
  /** Šifrovaný text je svázaný s účtem a položkou, takže ho nejde podstrčit jinam. */
  const aad = (userId: string, id: string) => Buffer.from(`${userId}:${id}`);
  return {
    seal(userId: string, item: WalletItem): string {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(aad(userId, item.id));
      const data = Buffer.concat([cipher.update(JSON.stringify(item), "utf8"), cipher.final(), cipher.getAuthTag()]);
      return `v1.${iv.toString("base64url")}.${data.toString("base64url")}`;
    },
    open(userId: string, id: string, sealed: string): WalletItem {
      const [version, iv, data] = sealed.split(".");
      if (version !== "v1" || !iv || !data) throw new Error("neznámý formát");
      const bytes = Buffer.from(data, "base64url");
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"), { authTagLength: 16 })
        .setAAD(aad(userId, id)).setAuthTag(bytes.subarray(-16));
      return walletItemSchema.parse(JSON.parse(Buffer.concat([decipher.update(bytes.subarray(0, -16)), decipher.final()]).toString("utf8")));
    },
  };
}
