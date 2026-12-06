import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "90px",
        background: "linear-gradient(130deg, #12363e, #0b1621 68%)",
        color: "#edf6fa",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
        <svg width="120" height="120" viewBox="0 0 34 34" fill="none">
          <rect
            x="0.5"
            y="0.5"
            width="33"
            height="33"
            rx="8"
            fill="#173f45"
            stroke="#49867b"
          />
          <g transform="translate(4 4)">
            <path
              d="M7 16h-1a2.5 2.5 0 0 0-2.5 2.5V22a2 2 0 0 0 2 2h17a2 2 0 0 0 2-2v-3.5a2.5 2.5 0 0 0-2.5-2.5h-1M9 19h10"
              stroke="#82c9c4"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <g transform="rotate(-13 14 10.5)">
              <rect
                x="8.5"
                y="4.25"
                width="11"
                height="12.5"
                rx="2.25"
                fill="#8af0dd"
              />
              <path
                d="m11.6 10.6 1.6 1.6 3.3-3.45"
                stroke="#123b39"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </svg>
        <div
          style={{
            display: "flex",
            fontSize: 93,
            fontWeight: 700,
            letterSpacing: -4,
          }}
        >
          <span>Election</span>
          <span style={{ color: "#65ddd0" }}>Open</span>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 32,
          color: "#b3c7d4",
          fontSize: 37,
        }}
      >
        Open data. Transparent elections.
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
