'use client';

import type { Pose } from '@/types';

export function ModelFigure(_props: { pose?: Pose }) {
  return (
    <svg
      viewBox="0 0 480 820"
      className="model-figure-svg"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
        <defs>
          <linearGradient id="skin-main" x1="180" y1="140" x2="340" y2="720" gradientUnits="userSpaceOnUse">
            <stop stopColor="#C68E6D" />
            <stop offset=".45" stopColor="#B77D60" />
            <stop offset="1" stopColor="#9A624B" />
          </linearGradient>
          <linearGradient id="skin-light" x1="200" y1="230" x2="300" y2="460" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D9A481" />
            <stop offset="1" stopColor="#B77D60" />
          </linearGradient>
          <linearGradient id="hair-main" x1="170" y1="70" x2="310" y2="320" gradientUnits="userSpaceOnUse">
            <stop stopColor="#2A1D22" />
            <stop offset=".5" stopColor="#18131A" />
            <stop offset="1" stopColor="#0D0A10" />
          </linearGradient>
          <linearGradient id="base-suit" x1="180" y1="270" x2="300" y2="500" gradientUnits="userSpaceOnUse">
            <stop stopColor="#EFE5D8" />
            <stop offset=".55" stopColor="#DED0C0" />
            <stop offset="1" stopColor="#C5B3A0" />
          </linearGradient>
          <linearGradient id="bare-leg" x1="190" y1="500" x2="300" y2="750" gradientUnits="userSpaceOnUse">
            <stop stopColor="#C68D6C" />
            <stop offset=".6" stopColor="#AD7358" />
            <stop offset="1" stopColor="#8C5743" />
          </linearGradient>
          <radialGradient id="face-glow" cx=".45" cy=".38" r=".65">
            <stop stopColor="#DCA986" />
            <stop offset=".65" stopColor="#C18A6A" />
            <stop offset="1" stopColor="#A86B55" />
          </radialGradient>
          <filter id="soft-shadow" x="-40%" y="-20%" width="180%" height="170%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
        </defs>

        {/* hair behind the figure */}
        <path
          d="M190 94C179 130 179 196 189 237C181 271 172 302 179 329C198 346 222 329 233 307C228 259 232 219 240 192C248 219 252 259 247 307C258 329 282 346 301 329C308 302 299 271 291 237C301 196 301 130 290 94C270 62 210 62 190 94Z"
          fill="url(#hair-main)"
          opacity=".96"
        />
        <path
          d="M199 91C206 62 228 49 252 52C277 55 294 74 298 103C282 87 260 77 240 81C225 84 211 91 199 105Z"
          fill="#3A2830"
          opacity=".8"
        />

        {/* base body silhouette */}
        <g filter="url(#soft-shadow)" opacity=".28">
          <ellipse cx="243" cy="760" rx="128" ry="18" fill="#0B0810" />
        </g>

        {/* legs */}
        <path
          d="M190 468C187 522 184 573 182 619C181 664 178 708 176 742C184 753 207 757 218 748C222 699 228 644 235 590C238 553 240 514 240 481L190 468Z"
          fill="url(#bare-leg)"
        />
        <path
          d="M290 468C293 522 296 573 298 619C299 664 302 708 304 742C296 753 273 757 262 748C258 699 252 644 245 590C242 553 240 514 240 481L290 468Z"
          fill="url(#bare-leg)"
        />
        <path
          d="M196 477C207 515 218 558 226 597C232 637 234 690 232 743"
          stroke="#EFC0A0"
          strokeOpacity=".2"
          strokeWidth="7"
        />
        <path
          d="M284 477C273 515 262 558 254 597C248 637 246 690 248 743"
          stroke="#EFC0A0"
          strokeOpacity=".14"
          strokeWidth="4"
        />
        <path
          d="M177 742C171 754 172 765 177 770C194 777 208 769 216 756C205 753 190 749 177 742Z"
          fill="#9A624B"
        />
        <path
          d="M303 742C309 754 308 765 303 770C286 777 272 769 264 756C275 753 290 749 303 742Z"
          fill="#9A624B"
        />
        <path
          d="M179 763C187 758 203 758 216 764C220 770 218 777 211 779C196 783 184 779 178 772Z"
          fill="#86513F"
        />
        <path
          d="M301 763C293 758 277 758 264 764C260 770 262 777 269 779C284 783 296 779 302 772Z"
          fill="#86513F"
        />
        <path d="M196 654C207 666 220 669 233 662" stroke="#C79677" strokeOpacity=".25" strokeWidth="2" />
        <path d="M284 654C273 666 260 669 247 662" stroke="#C79677" strokeOpacity=".25" strokeWidth="2" />

        {/* arms */}
        <path
          d="M164 253C150 264 142 290 135 323C127 358 119 397 112 430C108 450 118 462 132 454C143 448 147 429 151 410C157 379 164 349 177 322L164 253Z"
          fill="url(#skin-main)"
        />
        <path
          d="M316 253C330 264 338 290 345 323C353 358 361 397 368 430C372 450 362 462 348 454C337 448 333 429 329 410C323 379 316 349 303 322L316 253Z"
          fill="url(#skin-main)"
        />
        <path
          d="M112 430C104 437 98 453 101 466C105 481 122 486 134 474C139 468 142 456 141 447L112 430Z"
          fill="#B77D60"
        />
        <path
          d="M368 430C376 437 382 453 379 466C375 481 358 486 346 474C341 468 338 456 339 447L368 430Z"
          fill="#B77D60"
        />
        <path
          d="M134 324C131 358 124 393 116 422"
          stroke="#E2AF8E"
          strokeOpacity=".22"
          strokeWidth="5"
        />
        <path
          d="M346 324C349 358 356 393 364 422"
          stroke="#E2AF8E"
          strokeOpacity=".15"
          strokeWidth="3"
        />

        {/* neck + collarbone */}
        <path d="M219 187H261V233C253 247 227 247 219 233V187Z" fill="#B77D60" />
        <path d="M219 201C228 211 252 211 261 201V219C252 230 228 230 219 219V201Z" fill="#9D644D" opacity=".55" />
        <path d="M194 243C206 233 221 230 240 234C259 230 274 233 286 243" stroke="#E3AD8B" strokeOpacity=".25" strokeWidth="2" />

        {/* torso and foundation suit */}
        <path
          d="M174 245C192 233 215 229 240 234C265 229 288 233 306 245L316 302L304 378L295 427C276 441 204 441 185 427L176 378L164 302Z"
          fill="url(#skin-light)"
        />
        <path
          d="M189 269C207 255 273 255 291 269L300 337L290 414C271 427 209 427 190 414L180 337Z"
          fill="url(#base-suit)"
        />
        <path
          d="M191 268C218 286 262 286 289 268C280 293 263 305 240 307C217 305 200 293 191 268Z"
          fill="#C9B7A4"
          opacity=".7"
        />
        <path
          d="M191 270C205 280 218 285 240 286C262 285 275 280 289 270"
          stroke="#F7EEE3"
          strokeOpacity=".8"
          strokeWidth="1.4"
        />
        <path
          d="M189 411C210 424 270 424 291 411"
          stroke="#F8EFE4"
          strokeOpacity=".55"
          strokeWidth="1.1"
        />
        <path
          d="M199 276C198 315 197 351 201 382M281 276C282 315 283 351 279 382"
          stroke="#BFAE9B"
          strokeOpacity=".45"
          strokeWidth="1"
        />
        {/* briefs */}
        <path
          d="M185 420C204 438 276 438 295 420L301 477C283 501 258 510 240 510C222 510 197 501 179 477L185 420Z"
          fill="url(#base-suit)"
        />
        <path
          d="M186 426C209 442 271 442 294 426M180 477C202 493 278 493 300 477"
          stroke="#FCF4E8"
          strokeOpacity=".6"
          fill="none"
        />
        <path d="M240 439V505" stroke="#B5A38F" strokeOpacity=".35" />
        <path
          d="M185 428C201 414 219 414 240 428C261 414 279 414 295 428"
          stroke="#F9F0E4"
          strokeOpacity=".5"
          fill="none"
        />
        <path d="M200 308C209 361 209 402 205 431" stroke="#FFF7EB" strokeOpacity=".22" strokeWidth="7" />
        <path d="M280 308C271 361 271 402 275 431" stroke="#8C7D6D" strokeOpacity=".15" strokeWidth="4" />

        {/* head */}
        <ellipse cx="240" cy="139" rx="41" ry="54" fill="url(#face-glow)" />
        <path
          d="M199 127C197 104 212 82 239 80C267 80 284 101 282 129C280 150 270 167 256 183C250 190 244 195 240 198C234 193 225 185 217 175C207 162 201 145 199 127Z"
          fill="url(#face-glow)"
        />
        {/* neck shadow */}
        <path d="M215 181C225 195 255 195 265 181C258 200 222 200 215 181Z" fill="#98604A" opacity=".5" />
        {/* hairline + brows + eyes */}
        <path
          d="M199 117C204 93 217 79 239 77C264 77 280 94 282 118C264 103 244 102 226 108C214 112 205 116 199 117Z"
          fill="#211820"
        />
        <path d="M211 123C219 119 228 119 234 123" stroke="#3B2627" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M246 123C252 119 261 119 269 123" stroke="#3B2627" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M213 136C219 131 228 131 233 136C228 144 219 144 213 136Z" fill="#F5E9DD" />
        <path d="M247 136C252 131 261 131 267 136C261 144 252 144 247 136Z" fill="#F5E9DD" />
        <circle cx="224" cy="136" r="4.2" fill="#2E1D1A" />
        <circle cx="257" cy="136" r="4.2" fill="#2E1D1A" />
        <circle cx="222.5" cy="134.5" r="1.2" fill="#FFF9F2" />
        <circle cx="255.5" cy="134.5" r="1.2" fill="#FFF9F2" />
        <path d="M209 129C218 123 228 123 236 129" stroke="#291B1E" strokeOpacity=".8" strokeWidth="1" />
        <path d="M245 129C253 123 262 123 271 129" stroke="#291B1E" strokeOpacity=".8" strokeWidth="1" />
        {/* nose */}
        <path d="M239 139C238 151 235 161 232 167C236 170 243 170 247 166" stroke="#925F49" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M233 169C237 171 242 171 246 168" stroke="#7F4E3D" strokeWidth="1" />
        {/* lips */}
        <path d="M224 182C232 177 247 177 255 182C247 188 234 191 224 182Z" fill="#7B3B40" />
        <path d="M224 182C233 185 245 185 255 182" stroke="#6B2E34" strokeWidth=".8" />
        <path d="M228 181C236 184 245 184 252 181" stroke="#D98F88" strokeOpacity=".4" strokeWidth=".8" />
        {/* cheeks + sculpt */}
        <ellipse cx="211" cy="158" rx="12" ry="6" fill="#C56F5C" opacity=".14" />
        <ellipse cx="269" cy="158" rx="12" ry="6" fill="#C56F5C" opacity=".14" />
        <path d="M204 147C206 166 214 182 226 191" stroke="#F0B291" strokeOpacity=".17" strokeWidth="5" />
        <path d="M276 147C274 166 266 182 254 191" stroke="#916047" strokeOpacity=".14" strokeWidth="5" />
        {/* ear */}
        <path d="M199 139C193 134 188 142 189 151C190 161 196 167 201 164" stroke="#AD7358" strokeWidth="5" strokeLinecap="round" />
        <path d="M281 139C287 134 292 142 291 151C290 161 284 167 279 164" stroke="#AD7358" strokeWidth="5" strokeLinecap="round" />

        {/* seams and highlights on base */}
        <path
          d="M240 287C237 326 237 370 240 407"
          stroke="#FFF9EF"
          strokeOpacity=".32"
          strokeWidth="1"
        />
        <path
          d="M203 472C219 492 260 492 279 472"
          stroke="#F9EFE2"
          strokeOpacity=".25"
          fill="none"
        />
      </svg>
  );
}
