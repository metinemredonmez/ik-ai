/**
 * Uygulama yapılandırması.
 *
 * API_BASE_URL: FastAPI backend'in adresi.
 *   - Emülatör (iOS Simulator) `localhost`'a erişebilir.
 *   - GERÇEK TELEFON `localhost`'a erişemez → geliştirme makinenizin LAN IP'sini
 *     yazın, örn. "http://192.168.1.34:8137". (macOS: `ipconfig getifaddr en0`)
 *   - Android emülatöründe host makinesi `http://10.0.2.2:<port>` üzerinden gelir.
 *
 * Backend varsayılan portu README'de `PORT=8137 ./run.sh` ile çalıştırılır.
 */
export const API_BASE_URL = 'http://localhost:8137';

/**
 * Demo modu (girişsiz) için kullanılan aktör. Backend kimlik doğrulaması
 * yapmaz; akış `actor_id` ile sürülür. Aday tarafı için Emre = candidate.id 1.
 */
export const DEMO_ACTOR_ID = 1;

/** Backend'in feed/swipe/matches için beklediği rol değeri. */
export const DEFAULT_ROLE = 'candidate' as const;
