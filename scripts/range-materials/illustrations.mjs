// Original paint masks. All paths use the same 1000-unit square as the material
// generator. The two sight panels have shorter source rectangles in that square.
const path = (d, fill, attrs = '') => `<path fill="${fill}" d="${d}" ${attrs}/>`;
const line = (d, color, width) =>
  path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linejoin="bevel"`);

const ink = '#161b21', chalk = '#fff3ca', oxide = '#d45427', amber = '#ffb12f';

// Each stroke starts blunt and tapers into split bristles. Repeated letters
// have their own paths, slant and baseline. No font files or text rasterizer.
export function sawblade() {
  const letters = [
    'M50 38L73 30 65 97 113 29 134 36 83 105 117 178 93 170 68 122 62 129 55 184 34 180Z',
    'M151 49L175 39 157 170 144 166 135 178Z',
    'M198 34L220 27 197 149 240 139 232 166 173 177Z',
    'M265 47L287 40 271 153 321 143 314 168 249 174Z',
    'M356 46L438 31 431 59 405 62 393 180 369 172 384 66 349 72Z',
    'M448 42L467 33 461 94 491 88 500 27 522 36 503 171 481 180 489 111 456 117 448 175 428 181Z',
    'M542 44L563 37 549 162 541 160 527 179Z',
    'M640 65L621 74 620 55 594 68 590 89 629 101 637 115 629 153 583 182 563 165 564 140 583 134 585 154 610 139 615 120 575 109 568 93 578 55 626 29 645 40Z',
    'M683 50L706 31 707 131 731 62 748 53 754 122 783 33 803 44 757 178 740 165 733 105 710 170 689 180Z',
    'M782 179L842 36 866 30 878 169 856 179 854 143 820 148 804 175ZM829 124L853 119 849 72Z',
    'M885 41L908 32 926 92 962 27 978 43 934 117 927 180 904 172 912 115Z',
  ];
  const body = letters.join(' ');
  const ochre = '#b09e77';
  return path('M0 30L560 7 463 16 1000 0 1000 219 850 211 865 222 0 250Z', oxide) +
    path('M12 24L307 19 261 27 740 10 720 18 997 9 986 199 640 193 732 205 0 215Z', ink) +
    path('M35 205L342 183 248 192 785 184 783 171 905 192 786 222 797 204 230 217 274 206Z', amber) +
    // Compress the brushwork around its centre, leaving the arrow and plate untouched.
    '<g transform="translate(0 16) scale(1 0.85)">' +
    path(body, '#7f3020', 'fill-rule="evenodd" transform="translate(4,6)"') +
    path(body, ochre, 'fill-rule="evenodd"') +
    path('M43 114L27 193 39 177 M80 94L124 27 105 44 M208 79L222 17 214 34 M251 151L241 187 256 168 M576 79L570 55 601 42 M703 143L693 194 703 172 M879 42L893 97 893 75 M920 162L915 195 926 181', ochre) +
    path('M153 43L148 125 145 97 M290 152L239 174 273 167 M404 111L379 171 392 156 M921 113L951 61 943 85', ink) +
    '</g>';
}

export function tally() {
  return 'M259 144L306 180 290 772 261 861 246 670Z M408 210L453 158 435 814 401 771 395 388Z M550 121L594 197 569 747 544 842 531 570Z M700 179L745 217 723 702 688 878 684 511Z';
}

// The cracked mirror bears a stamped "NEXT OF KIN" plate. Thick cut letters
// with generous counters stay readable after the stamp shrinks to 50 pixels.
export function kin() {
  const letters = [
    'M18 211L20 38 46 37 82 136 82 35 107 37 105 211 81 212 44 115 44 210Z',
    'M123 36L199 36 198 66 151 66 151 102 189 102 189 132 150 132 150 178 201 178 199 209 122 210Z',
    'M214 36L245 34 261 87 277 35 306 36 276 116 305 209 275 210 259 151 242 210 211 211 243 118Z',
    'M313 36L400 36 400 69 372 69 371 211 342 212 343 70 313 69Z',
    'M450 55L469 36 518 36 536 55 536 193 518 212 469 212 450 193Z M479 68L479 180 506 180 507 68Z',
    'M552 37L629 37 629 69 582 69 582 110 623 110 623 142 582 142 582 211 552 211Z',
    'M680 36L710 36 710 103 741 35 773 36 735 114 774 210 743 210 714 143 710 157 710 211 680 212Z',
    'M790 35L859 35 859 64 839 64 839 180 859 180 859 210 790 210 790 180 810 180 810 64 790 64Z',
    'M878 210L880 37 907 37 944 135 944 36 971 36 971 211 944 210 906 114 906 211Z',
  ];
  return path(letters.join(' '),'#fff4d6','fill-rule="evenodd"');
}

// A junkyard dog with a snapped chain, built entirely from hooked arrow forms.
function dog() {
  return path('M54 588L222 238 368 197 619 103 557 183 884 131 831 213 979 391 776 751 762 689 481 871 187 824Z', oxide) +
    path('M18 424L218 456 68 256 350 366 230 107 497 277 700 27 699 224 960 105 820 358 975 311 821 559 919 576 571 792 176 748 47 572 190 551Z', ink) +
    path('M314 191L495 311 451 370 592 293 671 108 631 332 879 175 744 402 857 368 708 498 848 472 725 551 780 559 564 697 300 670 175 562 334 550 154 327 404 411Z', chalk) +
    path('M641 363L703 333 812 245 702 408 768 398 612 514 731 480 671 564 727 559 562 672 414 650 565 592 439 510Z', amber) +
    path('M160 469L373 459 320 413 545 436 674 388 602 507 685 493 553 611 345 573 422 534 198 534Z', ink) +
    path('M429 470L581 451 522 509Z', oxide) + path('M461 475L533 464 510 485Z', chalk) +
    path('M333 550L248 613 309 724 466 721 435 761 628 713 529 842 371 776 262 772 170 638 108 594Z', ink) +
    path('M194 586L280 563 258 623 312 597 310 657 367 639 339 708 277 679Z M406 701L444 623 470 679 545 634 517 690Z', chalk) +
    path('M101 442L28 348 227 414 214 432Z M772 639L911 589 827 671Z M279 205L178 110 289 162Z', amber) +
    line('M157 781L78 722 111 690 201 752 171 792 M111 758L74 804 16 764 33 720 80 751', ink, 20) +
    line('M86 564L17 620 M303 814L436 866 M864 365L960 292 M833 429L960 336 M238 259L290 327', ink, 9) +
    line('M538 336L599 240 M660 247L677 222 M268 475L355 483 M190 356L321 410 M799 496L919 415', chalk, 8);
}

// A split flywheel and two long, overlapping lightning-shaped rail spikes.
function flywheel() {
  const teal = '#208489', frost = '#a1e1cb', dark = '#1a1823';
  const spike = 'M54 654L320 398 231 418 431 190 588 149 408 327 592 293 372 516 487 494 231 770 298 617Z';
  const rail = 'M421 872L590 594 448 620 712 351 643 356 905 134 773 346 954 257 670 550 814 506Z';
  return path('M106 296L459 145 381 279 759 72 675 260 920 238 802 737 574 788 547 851 94 843Z', teal) +
    line('M73 587A411 290 0 1 1 798 653 M82 610Q219 935 893 584', dark, 48) +
    line('M76 556A385 284 0 1 1 874 502 M241 763Q500 913 933 500', chalk, 13) +
    path('M236 615L38 415 310 486 254 255 505 504 630 230 741 461 924 452 584 679 470 578 194 759Z', dark) +
    path(`${spike} ${rail}`, dark, 'stroke="#171620" stroke-width="45" stroke-linejoin="bevel" transform="translate(10,25)"') +
    path(spike, chalk, 'stroke="#171620" stroke-width="20" stroke-linejoin="miter"') +
    path('M112 604L426 438 342 538 385 535 268 689 336 575Z M431 217L315 357 360 335 525 181Z', '#ee7e34') +
    path(rail, frost, 'stroke="#171620" stroke-width="20" stroke-linejoin="bevel"') +
    path('M506 772L657 541 544 569 673 427 664 465 834 346 624 569 722 539Z', teal) +
    line('M239 384L422 191 496 177 M654 375L768 307 M483 576L570 494 M511 688L551 630', chalk, 11) +
    path('M20 258L201 331 160 247 270 327 152 360Z M713 728L875 662 780 758 894 705 817 815Z', dark) +
    line('M140 141L212 229 M130 185L186 248 M107 213L165 268 M897 629L954 561 M899 663L970 580 M637 813L737 744', dark, 13);
}

// A crooked crane hook chasing a pair of chevrons. The bolt eye is scored
// through twice, with the long tail following the fall of the paint.
export function hook(random) {
  const petrol = '#28515b';
  let spray = '';
  for (let i = 0; i < 210; i++) {
    const x = 30 + 929*random(), y = 85 + 439*random(), r = 1.8 + 8*random()**4;
    const color = i%5 ? ink : oxide;
    spray += `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
    if (i < 15) {
      const u = 185 + 582*random(), v = 502 + random()*139;
      spray += path(`M${u} 326l${6+r} -6 L${u+2} ${v} l-4 5 -3 -7Z`,color);
    }
  }
  return spray +
    path('M65 264L252 78 316 112 409 68 333 188 619 88 950 238 741 415 891 449 328 566 126 465 45 406 211 341Z',oxide) +
    path('M31 147L345 191 253 283 84 322 230 247Z M251 121L506 212 242 379 96 415 298 269Z',ink) +
    path('M74 171L292 209 256 249 188 272 228 233Z M304 165L468 220 225 366 361 240Z',chalk) +
    path('M174 454L385 292 365 384 450 343 526 278 479 163 541 44 694 25 773 146 729 242 656 258 706 337 668 463 494 550 307 489 268 581 259 456Z',ink) +
    path('M276 413L356 336 339 427 475 383 570 286 530 179 563 91 684 58 729 160 666 228 600 227 667 328 620 433 495 503 367 472 295 449Z',amber) +
    path('M625 48L727 122 665 214 567 183 565 108Z M313 422L365 430 459 416 571 347 510 445 432 465Z',petrol) +
    path('M592 97L658 83 694 138 651 183 596 166Z M476 493L565 419 597 398 637 336 607 432Z',chalk) +
    path('M585 111L701 133 650 164 613 160Z M736 349L843 288 776 403 953 331 782 470 699 472Z',ink) +
    line('M565 117L715 140 M588 155L675 169 M218 499L383 549 M725 497L820 478 M711 538L776 517',ink,11) +
    line('M251 493L337 514 M279 499L349 523 M342 418L459 391 M589 325L626 291 M812 415L872 387',chalk,9) +
    path('M750 121L848 37 814 114 956 97 825 184 877 121Z M355 597L569 552 409 617Z',ink);
}

export function graffiti(alternate, random) {
  let flecks = '', runs = '';
  for (let i = 0; i < 390; i++) {
    const x = random() * 996, y = 75 + random() * 809;
    const r = 1 + random() ** 4 * 11;
    const fill = i % 3 ? ink : alternate ? '#208489' : oxide;
    flecks += `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
    if (i < 30) {
      const x = 108 + random() * 755, top = 516 + random() * 145;
      const bottom = 742 + random() * 234;
      runs += path(`M${x} ${top}l${r + 4} -8 L${x + 1} ${bottom} l-4 6 -3 -6Z`, fill);
    }
  }
  return flecks + runs + (alternate ? flywheel() : dog());
}
