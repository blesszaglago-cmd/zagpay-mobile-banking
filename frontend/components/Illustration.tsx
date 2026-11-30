export function Illustration({ secure = false }: { secure?: boolean }) {
  return (
    <svg
      className="onboarding-art"
      viewBox="0 0 360 350"
      role="img"
      aria-label={
        secure ? "A lock protecting your money" : "A phone, bank card and coins"
      }
    >
      <defs>
        <linearGradient id="purple" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#c5acff" />
          <stop offset="1" stopColor="#743ade" />
        </linearGradient>
        <linearGradient id="lime" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e4ff77" />
          <stop offset="1" stopColor="#b9ed00" />
        </linearGradient>
        <linearGradient id="screen" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#e4dbff" />
        </linearGradient>
      </defs>
      <ellipse
        cx="184"
        cy="311"
        rx="129"
        ry="15"
        fill="#c6c5f3"
        opacity=".22"
      />
      <path
        d="M82 258C14 191 45 64 142 48c98-16 166 48 150 134"
        fill="none"
        stroke="#171128"
        strokeWidth="23"
      />
      <path
        d="M82 258C14 191 45 64 142 48c98-16 166 48 150 134"
        fill="none"
        stroke="url(#purple)"
        strokeWidth="16"
        strokeDasharray="8 12"
      />
      <path
        d="M248 230c20 0 39-3 52 3l47 40-12 49-39-2-68-38z"
        fill="#101019"
      />
      <path
        d="m300 234 20 34m-48-20 39 40m-65-24 42 34"
        fill="none"
        stroke="#ada2df"
        strokeWidth="1.5"
      />
      <path
        d="m338 277 21 12v47l-37-15z"
        fill="#fff"
        stroke="#101019"
        strokeWidth="1"
      />
      <g transform="rotate(-11 200 207)">
        <rect x="143" y="124" width="110" height="180" rx="17" fill="#15121b" />
        <rect
          x="149"
          y="129"
          width="98"
          height="168"
          rx="12"
          fill="url(#screen)"
          stroke="#15121b"
        />
        <rect x="178" y="132" width="38" height="7" rx="4" fill="#15121b" />
        <text
          x="159"
          y="160"
          fontSize="10"
          fontFamily="sans-serif"
          fontWeight="700"
        >
          Spending
        </text>
        <rect x="159" y="170" width="78" height="61" rx="5" fill="url(#lime)" />
        <path
          d="m166 215 17-20 15 10 28-22"
          fill="none"
          stroke="#16141e"
          strokeWidth="2"
        />
        <circle cx="198" cy="257" r="16" fill="url(#purple)" />
        <path d="M191 257h14m-7-7v14" stroke="#fff" strokeWidth="2" />
        <rect x="180" y="287" width="35" height="3" rx="2" fill="#15121b" />
      </g>
      <g transform="rotate(-12 93 152)">
        <rect
          x="36"
          y="122"
          width="114"
          height="67"
          rx="7"
          fill="url(#lime)"
          stroke="#242126"
          strokeWidth="1.5"
        />
        <rect x="36" y="136" width="114" height="10" fill="#16121d" />
        <rect
          x="49"
          y="154"
          width="17"
          height="13"
          rx="3"
          fill="#ded4b4"
          stroke="#272526"
        />
        <text
          x="111"
          y="177"
          fontSize="10"
          fontFamily="sans-serif"
          fontWeight="700"
        >
          VISA
        </text>
      </g>
      <g transform="rotate(17 275 99)">
        <path
          d="M260 72h36l8 8v35l-8 8h-36l-8-8V80z"
          fill="#fff"
          stroke="#18141c"
        />
        <path
          d="M264 69h36l8 8v35l-8 8h-36l-8-8V77z"
          fill="#f2effa"
          stroke="#18141c"
        />
        <path d="M271 83h20v8h-12v8h12v8h-20v-8h-6v-8h6z" fill="#17131f" />
      </g>
      <g transform="rotate(-19 72 279)">
        <path
          d="m54 259 8-7 8 4 10-3 5 8 9 5-2 10 5 9-8 7-3 9-11-1-9 4-6-8-10-3 1-11-3-9z"
          fill="#fff"
          stroke="#a688dd"
        />
        <text
          x="57"
          y="286"
          fontSize="27"
          fontFamily="sans-serif"
          fill="#b094ee"
        >
          %
        </text>
      </g>
      <circle cx="118" cy="242" r="19" fill="url(#lime)" stroke="#18141c" />
      <path
        d="m109 240 9 10 8-14"
        fill="none"
        stroke="#18141c"
        strokeWidth="2"
      />
      {secure && (
        <g>
          <rect
            x="112"
            y="119"
            width="136"
            height="135"
            rx="24"
            fill="url(#purple)"
            stroke="#28203a"
            strokeWidth="2"
          />
          <path
            d="M144 126v-19a36 36 0 0 1 72 0v19"
            fill="none"
            stroke="#17131f"
            strokeWidth="14"
          />
          <circle cx="180" cy="178" r="13" fill="#fff" />
          <path d="m175 187-3 24h16l-3-24" fill="#fff" />
        </g>
      )}
    </svg>
  );
}
