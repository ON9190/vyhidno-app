import { permanentRedirect } from "next/navigation";

/** Стара адреса лендінгу: тепер він на головній. */
export default function RadarRedirect() {
  permanentRedirect("/");
}
