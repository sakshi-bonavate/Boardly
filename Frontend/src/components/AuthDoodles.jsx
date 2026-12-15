function AuthDoodles() {
  return (
    <div className="auth-doodles" aria-hidden="true">
      <svg
        className="auth-doodles-svg"
        xmlns="http://www.w3.org/2000/svg"
        width="100%"
        height="100%"
      >
        <defs>
          <pattern
            id="boardly-doodle-pattern"
            width="680"
            height="520"
            patternUnits="userSpaceOnUse"
          >
            {/* Swirl loop (pink) */}
            <path
              d="M36 48 C58 34, 76 62, 52 74 C36 82, 32 62, 52 58 C78 54, 86 92, 56 106 C38 114, 34 98, 52 94 C72 90, 74 122, 46 132"
              fill="none"
              stroke="#f472b6"
              strokeWidth="2.6"
              strokeLinecap="round"
            />

            {/* Smiley face (mint) */}
            <g stroke="#2dd4bf" strokeWidth="2.8" strokeLinecap="round" fill="none">
              <ellipse cx="132" cy="46" rx="3" ry="6" fill="#2dd4bf" />
              <ellipse cx="156" cy="46" rx="3" ry="6" fill="#2dd4bf" />
              <path d="M116 62 C126 84, 162 84, 172 62" />
            </g>

            {/* Double hearts on stems (rose) */}
            <g stroke="#ec4899" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M226 98 Q232 64 218 36" />
              <path d="M218 36 C210 24, 198 30, 206 40 C212 46, 218 48, 218 48 C218 48, 224 44, 228 36 C232 26, 220 22, 218 36 Z" />
              <path d="M236 96 Q244 72 246 54" />
              <path d="M246 54 C242 46, 234 50, 240 56 C243 60, 246 61, 246 61 C246 61, 249 58, 252 54 C254 48, 247 46, 246 54 Z" />
            </g>

            {/* Checkmark (blue) */}
            <path
              d="M286 38 L302 56 L342 20"
              fill="none"
              stroke="#3b82f6"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Sun with smiling face (amber) */}
            <g stroke="#fbbf24" strokeWidth="2.6" strokeLinecap="round" fill="none">
              <circle cx="394" cy="48" r="19" />
              <circle cx="388" cy="44" r="1.5" fill="#fbbf24" />
              <circle cx="400" cy="44" r="1.5" fill="#fbbf24" />
              <path d="M387 52 Q394 59 401 52" />
              <path d="M394 18 L394 24 M394 72 L394 78 M364 48 L370 48 M418 48 L424 48 M372 26 L377 31 M411 65 L416 70 M416 26 L411 31 M377 65 L372 70" />
            </g>

            {/* Scalloped cloud/wave top right (pink) */}
            <path
              d="M468 38 C482 22, 502 22, 510 36 C524 22, 544 26, 548 40 C562 28, 582 32, 584 46 C598 34, 616 40, 622 52"
              fill="none"
              stroke="#f472b6"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Rainbow (amber, pink, blue) */}
            <g fill="none" strokeWidth="4" strokeLinecap="round">
              <path d="M604 128 C604 82, 658 82, 658 128" stroke="#fbbf24" />
              <path d="M615 128 C615 96, 647 96, 647 128" stroke="#f472b6" />
              <path d="M626 128 C626 110, 636 110, 636 128" stroke="#3b82f6" />
            </g>

            {/* Speech bubble (cobalt blue) */}
            <g stroke="#3b82f6" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M126 154 C94 156, 78 182, 86 206 C92 224, 110 232, 114 234 L106 250 L132 238 C166 240, 192 222, 190 194 C188 166, 158 152, 126 154 Z" />
              <circle cx="118" cy="196" r="3.5" />
              <circle cx="137" cy="196" r="3.5" />
              <circle cx="156" cy="196" r="3.5" />
            </g>

            {/* Sparkles (amber) */}
            <g stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M36 186 Q44 206 58 214 Q44 222 36 242 Q28 222 14 214 Q28 206 36 186 Z" />
              <path d="M68 232 Q72 242 80 246 Q72 250 68 260 Q64 250 56 246 Q64 242 68 232 Z" />
            </g>

            {/* Curved block arrow (lavender) */}
            <path
              d="M222 204 Q264 176 300 174 L294 162 L322 174 L300 194 L302 182 Q268 188 236 218"
              fill="none"
              stroke="#a78bfa"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Dashed curved arrow (pink) */}
            <g stroke="#f472b6" strokeWidth="2.2" strokeLinecap="round" fill="none">
              <path d="M150 282 Q170 264 188 282 T222 280" strokeDasharray="6 7" />
              <path d="M214 272 L224 280 L214 288" />
            </g>

            {/* Hashtag (indigo) */}
            <path
              d="M274 248 L266 286 M292 248 L284 286 M258 262 L298 258 M255 276 L295 272"
              fill="none"
              stroke="#6366f1"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            {/* Sketchy oval (amber) */}
            <ellipse
              cx="360"
              cy="226"
              rx="42"
              ry="24"
              transform="rotate(-8 360 226)"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.8"
            />

            {/* Wavy upward arrow (blue) */}
            <g stroke="#3b82f6" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M416 266 C428 252, 444 268, 442 246 C440 226, 464 236, 464 214 C464 198, 480 202, 480 184" />
              <path d="M472 192 L480 182 L487 192" />
            </g>

            {/* Crown (rose) */}
            <path
              d="M522 214 L512 174 L536 190 L552 158 L566 190 L592 176 L580 214 Z"
              fill="none"
              stroke="#ec4899"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Curly brace & accent (blue + teal) */}
            <path
              d="M634 186 C618 188, 622 222, 608 232 C622 242, 616 280, 634 290"
              fill="none"
              stroke="#3b82f6"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <g stroke="#14b8a6" strokeWidth="2.4" strokeLinecap="round" fill="none">
              <path d="M648 214 Q654 226 642 230" />
              <path d="M664 214 Q658 226 670 230" />
              <path d="M644 244 Q656 238 666 246" />
            </g>

            {/* Loopy line (blue) */}
            <path
              d="M24 338 C56 328, 72 296, 56 292 C40 288, 42 322, 74 318 C96 314, 102 288, 86 286 C72 284, 78 314, 114 304"
              fill="none"
              stroke="#3b82f6"
              strokeWidth="2.6"
              strokeLinecap="round"
            />

            {/* Radiating heart (mint) */}
            <g stroke="#10b981" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M266 362 C250 344, 232 324, 246 310 C258 298, 266 314, 266 318 C266 314, 274 298, 286 310 C300 324, 282 344, 266 362 Z" />
              <path d="M222 308 L234 316 M216 330 L232 330 M224 352 L236 344 M310 308 L298 316 M316 330 L300 330 M308 352 L296 344" />
            </g>

            {/* Spiral (rose) */}
            <path
              d="M360 304 C370 304, 372 316, 360 318 C346 320, 344 300, 358 294 C376 288, 386 310, 376 326 C364 342, 338 336, 336 314 C334 290, 362 276, 382 288"
              fill="none"
              stroke="#ec4899"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Loopy ribbon (teal) */}
            <path
              d="M422 332 C450 328, 466 298, 452 296 C438 294, 444 324, 474 316 C496 310, 502 286, 488 286 C476 286, 484 314, 520 294"
              fill="none"
              stroke="#14b8a6"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Lightning bolts (lavender) */}
            <g stroke="#a78bfa" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M558 252 L536 292 L554 292 L544 332 L578 282 L560 282 Z" />
              <path d="M588 292 L574 316 L586 316 L580 340 L602 310 L590 310 Z" />
            </g>

            {/* Starburst (pink) */}
            <path
              d="M72 382 L82 414 L108 390 L98 422 L134 416 L104 438 L142 450 L102 456 L124 484 L90 468 L94 504 L74 472 L56 502 L60 466 L26 482 L48 454 L14 446 L46 434 L18 408 L54 418 L44 386 L66 414 Z"
              fill="none"
              stroke="#ec4899"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />

            {/* Exclamation mark (amber) */}
            <g stroke="#fbbf24" strokeWidth="2.8" strokeLinecap="round" fill="none">
              <path d="M164 460 C168 456, 174 460, 170 474 L162 494 C158 498, 152 492, 156 480 Z" />
              <circle cx="156" cy="508" r="4.5" />
            </g>

            {/* Loopy arrow (lavender) */}
            <g stroke="#a78bfa" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M326 474 C298 486, 276 474, 282 456 C288 440, 304 452, 290 466 C272 480, 240 466, 246 446 C252 432, 266 444, 250 456 C228 468, 198 446, 170 404" />
              <path d="M166 418 L168 402 L182 408" />
            </g>

            {/* Five-point star (amber) */}
            <path
              d="M366 416 L376 440 L402 442 L382 458 L388 484 L366 470 L344 484 L350 458 L330 442 L356 440 Z"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />

            {/* Check & X circles (blue) */}
            <g stroke="#3b82f6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <circle cx="444" cy="410" r="14" />
              <path d="M437 410 L443 416 L454 402" />
              <circle cx="490" cy="408" r="14" />
              <path d="M484 402 L496 414 M496 402 L484 414" />
            </g>

            {/* Curved upward arrow (mint) */}
            <g stroke="#10b981" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M524 472 C530 432, 554 422, 574 424 C594 426, 610 398, 612 368" />
              <path d="M604 376 L612 366 L619 376" />
            </g>

            {/* Tall spring coil (amber) */}
            <path
              d="M652 384 C670 392, 668 418, 650 416 C638 414, 642 400, 656 404 C672 410, 670 440, 652 438 C640 436, 644 424, 658 428 C674 434, 670 468, 654 468 C642 468, 646 454, 660 458 C674 464, 668 494, 650 498"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.3"
              strokeLinecap="round"
            />

            {/* Bottom wave (blue) */}
            <path
              d="M210 496 Q222 508 234 494 Q246 508 258 494 Q270 508 282 494 Q294 508 306 494 Q318 508 330 494 Q342 508 354 494 Q366 508 378 494"
              fill="none"
              stroke="#3b82f6"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            {/* Small heart bottom right (pink) */}
            <path
              d="M584 504 C568 482, 566 462, 578 456 C588 450, 592 464, 590 470 C594 464, 604 452, 612 462 C620 472, 600 490, 584 504 Z"
              fill="none"
              stroke="#f472b6"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="url(#boardly-doodle-pattern)" />
      </svg>
    </div>
  );
}

export default AuthDoodles;
