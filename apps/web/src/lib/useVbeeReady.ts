"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

/** Whether Vbee voices can be used now. The server lists them only when it has Vbee credentials. */
export function useVbeeReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api.getVoices().then(
      (res) => setReady(res.items.some((v) => v.provider === "vbee")),
      () => {}, // unknown: promise nothing
    );
  }, []);
  return ready;
}
