import { describe, expect, it } from "vitest";
import { translateReason } from "./i18n.js";

describe("translateReason", () => {
  it("pasa a español los avisos frecuentes del VRR", () => {
    expect(translateReason("Verspätung eines vorausfahrenden Zuges")).toBe("Retraso de un tren que le precede");
    expect(translateReason("Verspätung aus vorheriger Fahrt")).toBe("Retraso acumulado del servicio anterior");
    expect(translateReason("Linie S1: WLAN verfügbar")).toBe("WiFi disponible");
    expect(translateReason("Halt entfällt")).toBe("Parada o servicio suprimido");
  });

  it("no traduce un aviso solo porque contiene eis, gleis o signal", () => {
    const hint = "Ein langer unbekannter Hinweis der nicht übersetzt wird";
    expect(translateReason(hint)).toBe(hint);
    expect(translateReason("Abfahrt Gleis 2")).toBe("Abfahrt Gleis 2");
    expect(translateReason("Bitte die Signalanlage beachten")).toBe("Bitte die Signalanlage beachten");
  });
});
