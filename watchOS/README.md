# Watch web simulation

Only synthetic exercises belong on the public `/watch` route. The setup and live view identify the simulation. The web viewer needs a network load. Keep the page in the foreground. Sound depends on gesture, browser, device, mute and power state. Neither sleep nor background delivery is assured. No native Apple Watch or Garmin readiness is established by browser tests.

The exercise keeps structured markers and clocks in memory. It never restores or modifies prior device storage. Navigating away, closing or reloading loses the exercise. After manual completion or the 60-minute exercise limit, a temporary summary expires at most 15 minutes after the recorded end when JavaScript can run. Start over or choose **Slet og afslut** to clear it. The time limit governs the exercise only.

Choose a rhythm or medication from its menu. An entry can be undone for two seconds. Repeated taps on the same action within 800 ms are ignored. The current HLR clock, adrenaline reminder and optional foreground sound derive from the log. A reminder never adds a drug entry. ROSC pauses cues. Re-arrest restarts the exercise cycle. Check actual device behavior independently.

## Transfer boundaries

- **AmbuAssist** generates local AAW exercise QR pages. The authenticated web app can import them from Hjertestop using the camera, a test photo or a pasted code. Review the exercise before opening its temporary summary. It cannot replace a clinical record or be resumed as one. AAW1 through AAW4 are supported. Mixed sessions, incomplete page sets and invalid sequences are rejected.
- **PPJ · test** generates marked simulation text for an isolated test note only. Its first line identifies the simulation and prohibits patient journal use. There is no live PPJ connection. Never scan it into a patient record.
- QR contents are plaintext timestamps and markers. Codes are unsigned. Never encode or photograph real records. The OS may retain photos or clipboard contents. The former network relay is disabled.

The public web page is separate from native Connect IQ. A round test viewport only checks layout. See [clinical and device acceptance](../docs/ARREST_REVIEW.md) for the open decisions and equipment checks.

Vendor licenses are bundled with qrcode-generator (MIT) and jsQR (Apache-2.0).
