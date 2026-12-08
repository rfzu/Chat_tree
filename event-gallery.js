(function () {
  function images(item) {
    return item.images && item.images.length ? item.images : item.image ? [{ src: item.image, alt: item.imageAlt || item.label }] : [];
  }

  function swipe(target, change) {
    var start = null;
    var moved = false;
    target.addEventListener('touchstart', function (event) {
      start = event.touches.length === 1 ? [event.touches[0].clientX, event.touches[0].clientY] : null;
      moved = false;
    }, { passive: true });
    target.addEventListener('touchend', function (event) {
      if (!start || !event.changedTouches.length) return;
      var dx = event.changedTouches[0].clientX - start[0];
      var dy = event.changedTouches[0].clientY - start[1];
      start = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { moved = true; change(dx < 0 ? 1 : -1); }
    }, { passive: true });
    target.addEventListener('touchcancel', function () { start = null; });
    target.addEventListener('click', function (event) {
      if (moved) { moved = false; event.preventDefault(); event.stopPropagation(); }
    }, true);
  }

  function create(items, label, eventId) {
    var index = 0;
    var figure = document.createElement('figure'); figure.className = 'event-gallery';
    figure.setAttribute('role', 'group'); figure.setAttribute('aria-label', 'Картинки события «' + label + '»');
    var frame = document.createElement(eventId ? 'button' : 'div'); frame.className = 'event-gallery-frame';
    if (eventId) {
      frame.type = 'button'; frame.classList.add('event-image-open');
      frame.dataset.openImage = eventId;
      frame.setAttribute('aria-label', 'Развернуть фото события «' + label + '»');
      frame.setAttribute('aria-haspopup', 'dialog');
    }
    var picture = document.createElement('img'); picture.decoding = 'async'; frame.append(picture);
    if (eventId) {
      var hint = document.createElement('span'); hint.className = 'event-image-hint';
      hint.textContent = 'На весь экран ⤢'; hint.setAttribute('aria-hidden', 'true'); frame.append(hint);
    }
    var controls = document.createElement('figcaption'); controls.className = 'event-gallery-controls';
    controls.hidden = items.length < 2;
    var previous = document.createElement('button'); previous.type = 'button'; previous.textContent = '←'; previous.setAttribute('aria-label', 'Предыдущая картинка');
    var counter = document.createElement('span'); counter.setAttribute('role', 'status');
    var next = document.createElement('button'); next.type = 'button'; next.textContent = '→'; next.setAttribute('aria-label', 'Следующая картинка');
    controls.append(previous, counter, next); figure.append(frame, controls);
    function show(delta) {
      index = (index + delta + items.length) % items.length;
      picture.src = items[index].src; picture.alt = items[index].alt || label;
      frame.dataset.imageIndex = String(index);
      counter.textContent = (index + 1) + ' / ' + items.length;
    }
    previous.addEventListener('click', function () { show(-1); });
    next.addEventListener('click', function () { show(1); });
    figure.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); show(event.key === 'ArrowRight' ? 1 : -1); }
    });
    swipe(frame, show); show(0);
    return figure;
  }
  window.EventGallery = { images: images, create: create, swipe: swipe };
  document.querySelectorAll('[data-event-gallery]').forEach(function (placeholder) {
    placeholder.replaceWith(create(JSON.parse(placeholder.dataset.images), placeholder.dataset.label));
  });
})();
