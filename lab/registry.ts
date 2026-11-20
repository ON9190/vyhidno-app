import { ebay } from "./connectors/ebay";
import { manual } from "./connectors/manual";
import { rss } from "./connectors/rss";
import { telegram } from "./connectors/telegram";
import { web } from "./connectors/web";
import type { Connector } from "./types";

/** Порядок = від найчистішого до найобмеженішого. */
export const CONNECTORS: Connector[] = [manual, telegram, ebay, rss, web];
export const byId = (id: string) => CONNECTORS.find((c) => c.id === id);
