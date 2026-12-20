/* 拍账 · 线性图标集（24×24，1.7 描边） */
(function (PZ) {
  'use strict';
  PZ.ICONS = {
    /* —— 分类图标 —— */
    bowl: '<path d="M4 11.5h16a8 8 0 0 1-16 0Z"/><path d="M8.5 20h7"/><path d="M9 8c0-1.6 1-2.2 2-2.2"/><path d="M13.5 8c0-1.6 1-2.2 2-2.2"/>',
    train: '<rect x="5" y="4" width="14" height="13" rx="4"/><path d="M5 11h14"/><path d="M8.5 17 6.5 20.5M15.5 17l2 3.5"/><path d="M9 13.8h.01M15 13.8h.01" stroke-width="2.6"/>',
    bag: '<path d="M5.6 8h12.8l1 11.4a1 1 0 0 1-1 1.1H5.6a1 1 0 0 1-1-1.1L5.6 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    bottle: '<path d="M10 3.5h4"/><path d="M11 3.5v3h2v-3"/><path d="M9.2 6.5h5.6v2.6l1.7 2.6v7.8a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-7.8l1.7-2.6V6.5Z"/><path d="M9.5 13.5h5"/>',
    home: '<path d="M4 11.5 12 4.2l8 7.3"/><path d="M6 10.2v9.3h12v-9.3"/><path d="M10 19.5v-5h4v5"/>',
    ticket: '<path d="M4 7h16v3.2a1.8 1.8 0 0 0 0 3.6V17H4v-3.2a1.8 1.8 0 0 0 0-3.6V7Z"/><path d="M14.5 7.5v1.8M14.5 11.1v1.8M14.5 14.7V16.5"/>',
    cross: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5V4Z"/>',
    book: '<path d="M12 6.6C10 5.1 7.5 4.6 4.5 4.6v12.8c3 0 5.5.5 7.5 2 2-1.5 4.5-2 7.5-2V4.6c-3 0-5.5.5-7.5 2Z"/><path d="M12 6.6v12.8"/>',
    gift: '<rect x="4" y="8.8" width="16" height="4" rx="1"/><path d="M5.5 12.8V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-6.2"/><path d="M12 8.8V20"/><path d="M12 8.8C10.6 6 8.2 5 7.2 6.4s1.8 2.8 4.8 2.4Zm0 0c1.4-2.8 3.8-3.8 4.8-2.4s-1.8 2.8-4.8 2.4Z"/>',
    phone: '<path d="M6 3.6h3.4l1.6 4.2-2.2 1.5a12.4 12.4 0 0 0 5.9 5.9l1.5-2.2 4.2 1.6V18a2.4 2.4 0 0 1-2.4 2.4A16.4 16.4 0 0 1 3.6 6 2.4 2.4 0 0 1 6 3.6Z"/>',
    paw: '<circle cx="7.2" cy="9.4" r="1.7"/><circle cx="11" cy="6.6" r="1.7"/><circle cx="15.2" cy="6.8" r="1.7"/><circle cx="18.3" cy="10.2" r="1.5"/><path d="M8.2 15.6c0-2.4 1.9-4.3 4.3-4.3s4.3 1.9 4.3 4.3c0 2.1-1.6 3.6-3.4 3.6-.8 0-1.5-.5-2.2-.5s-1.5.5-2.2.5c-1.8 0-3.4-1.5-3.4-3.6Z"/>',
    dumbbell: '<path d="M6.8 9v6M4.2 10v4M17.2 9v6M19.8 10v4M6.8 12h10.4"/>',
    plane: '<path d="M20.5 4.2 3.8 11.2l6.2 2.6 2.6 6.2 7.9-15.8Z"/><path d="M10 13.8 20.5 4.2"/>',
    dots: '<circle cx="6" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
    banknote: '<rect x="3" y="6.5" width="18" height="11" rx="2.2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.6 9.8v.01M17.4 14.2v.01" stroke-width="2.4"/>',
    medal: '<path d="m12 3.8 2.5 5 5.5.8-4 3.9.9 5.5L12 16.4 7.1 19l.9-5.5-4-3.9 5.5-.8 2.5-5Z"/>',
    trend: '<path d="M4 17.2 9.5 11.6l3.5 3.5 6.8-7.3"/><path d="M15 7.8h4.8v4.8"/>',
    refund: '<path d="M4.2 9.6A8.4 8.4 0 1 1 5 16.2"/><path d="M4 4.6v5h5"/>',
    envelope: '<rect x="4" y="5" width="16" height="14" rx="2.6"/><path d="M5 7.4c2 3 4.4 4.6 7 4.6s5-1.6 7-4.6"/><circle cx="12" cy="15" r="2"/>',
    coins: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7"/><path d="M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
    /* —— 更多可选图标 —— */
    coffee: '<path d="M5 9h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14.5V9Z"/><path d="M16 10h1.8a2.6 2.6 0 0 1 0 5.2H16"/><path d="M7 4.5v2M10.5 4.5v2M14 4.5v2"/>',
    car: '<path d="M4.5 15.5v-2l1.6-4.4A2 2 0 0 1 8 7.8h8a2 2 0 0 1 1.9 1.3l1.6 4.4v2"/><path d="M3.8 15.5h16.4v3.2h-2.4v-1.4H6.2v1.4H3.8v-3.2Z"/><path d="M7 15.5h.01M17 15.5h.01" stroke-width="2.6"/>',
    music: '<path d="M9 18.2V6.2l10-2v11.6"/><circle cx="6.6" cy="18.2" r="2.4"/><circle cx="16.6" cy="15.8" r="2.4"/>',
    heart: '<path d="M12 20s-7.5-4.4-7.5-9.6A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 7.5 2.9C19.5 15.6 12 20 12 20Z"/>',
    baby: '<circle cx="12" cy="13" r="6.5"/><path d="M9.5 12h.01M14.5 12h.01" stroke-width="2.4"/><path d="M10 15.6c1.2 1 2.8 1 4 0"/><path d="M12 6.5c0-1.8 1.6-3 3.4-2.6"/>',
    shirt: '<path d="M8.5 4.5 4 7.2l1.6 4 2.4-1V19.5h8V10.2l2.4 1 1.6-4-4.5-2.7a3.5 3.5 0 0 1-7 0Z"/>',
    wifi: '<path d="M3.5 9.5a12 12 0 0 1 17 0"/><path d="M6.8 13a7.4 7.4 0 0 1 10.4 0"/><path d="M10 16.4a3 3 0 0 1 4 0"/><circle cx="12" cy="19.2" r=".8" fill="currentColor" stroke="none"/>',
    bolt: '<path d="M13 3 5.5 13.5H11L10 21l7.5-10.5H12L13 3Z"/>',
    water: '<path d="M12 3.8c3.4 4 5.8 6.9 5.8 10a5.8 5.8 0 0 1-11.6 0c0-3.1 2.4-6 5.8-10Z"/>',
    scissors: '<circle cx="6.5" cy="7" r="2.5"/><circle cx="6.5" cy="17" r="2.5"/><path d="M8.6 8.4 19.5 17M8.6 15.6 19.5 7"/>',
    umbrella: '<path d="M3.5 12a8.5 8.5 0 0 1 17 0c-1.4-1.2-2.8-1.2-4.2 0-1.4-1.2-2.8-1.2-4.3 0-1.4-1.2-2.8-1.2-4.2 0-1.5-1.2-2.9-1.2-4.3 0Z"/><path d="M12 12v6.2a2 2 0 0 0 4 0"/>',
    briefcase: '<rect x="3.5" y="7.5" width="17" height="12" rx="2.2"/><path d="M9 7.5V5.8a1.8 1.8 0 0 1 1.8-1.8h2.4A1.8 1.8 0 0 1 15 5.8v1.7"/><path d="M3.5 13h17"/>',
    camera: '<path d="M4 8.6h2.8L8.3 6h7.4l1.5 2.6H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.6a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.4" r="3.4"/>',
    cart: '<path d="M3.5 4.5h2.2l2.3 10.4h9.6l1.9-7.4H6.4"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16" height="11" rx="2.5"/><circle cx="16" cy="13.5" r="1.1" fill="currentColor" stroke="none"/>',
    leaf: '<path d="M5 19c0-8 5.5-13 14.5-13.5C20 14.5 14.5 20 5 19Z"/><path d="M5 19c3.5-4.5 7.5-8 12-10.5"/>',
    star: '<path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.3 7.2 18.9l.9-5.4L4.2 9.7l5.4-.8L12 4Z"/>',
    /* —— 界面图标 —— */
    scan: '<path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5"/><path d="M4 12h16"/>',
    search: '<circle cx="11" cy="11" r="6.6"/><path d="m20 20-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    left: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
    right: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.6 4.4 4.4L19 7.4"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.6h5V7M6.6 7l.9 12a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l.9-12"/><path d="M10 11v5.5M14 11v5.5"/>',
    download: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11"/><path d="M5 19.5h14"/>',
    upload: '<path d="M12 15.5v-11M7.5 8.5 12 4l4.5 4.5"/><path d="M5 19.5h14"/>',
    clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3 2"/>',
    alert: '<path d="M12 4.5 21 19.5H3L12 4.5Z"/><path d="M12 10v4.4M12 17.1v.3"/>',
    edit: '<path d="M4.5 19.5h4L19 9l-4-4L4.5 15.5v4Z"/><path d="m13.5 6.5 4 4"/>',
    bookTab: '<path d="M5 4.5h11.5a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2v-13Z"/><path d="M5 16.5a2 2 0 0 1 2-2h11.5"/><path d="M9 8.5h5"/>',
    chart: '<path d="M4 20h16"/><path d="M7.2 20v-6M12 20V8M16.8 20v-9"/>',
    sliders: '<path d="M4 7h8.5M17.5 7H20M4 12h2.5M11.5 12H20M4 17h10.5M19.5 17H20"/><circle cx="15" cy="7" r="2.1"/><circle cx="9" cy="12" r="2.1"/><circle cx="17" cy="17" r="2.1"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="2.6"/><circle cx="8.6" cy="9.6" r="1.5"/><path d="m4.5 17 5.2-5.2 3.4 3.4 2.6-2.6 3.8 4"/>',
    down: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5"/>',
    up: '<path d="m6.5 14.5 5.5-5.5 5.5 5.5"/>',
    spark: '<path d="M12 3.5 13.8 9l5.7 1.7-5.7 1.8L12 18l-1.8-5.5L4.5 10.7 10.2 9 12 3.5Z"/><path d="M18.5 16.5v3M17 18h3"/>',
    shield: '<path d="M12 3.5 19 6v5.5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6l7-2.5Z"/><path d="m9 12 2.2 2.2L15.2 10"/>'
  };

  PZ.icon = function (name, size, sw) {
    var s = size || 20;
    var w = sw || 1.7;
    return '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PZ.ICONS[name] || PZ.ICONS.dots) + '</svg>';
  };
})(window.PZ = window.PZ || {});
