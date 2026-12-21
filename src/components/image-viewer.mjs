export function createImageViewer() {
  let imageViewer = document.getElementById("image-viewer");
  let viewerPhoto = document.getElementById("image-viewer-photo");
  let imageOpener = null;
  let viewerImages = [];
  let viewerIndex = 0;
  let viewerControls = document.createElement("nav");
  viewerControls.className = "event-gallery-controls image-viewer-controls";
  viewerControls.setAttribute("aria-label", "Перелистывание картинок");
  let viewerPrevious = document.createElement("button"); viewerPrevious.type = "button"; viewerPrevious.textContent = "←";
  viewerPrevious.setAttribute("aria-label", "Предыдущая картинка");
  let viewerCounter = document.createElement("span"); viewerCounter.setAttribute("role", "status");
  let viewerNext = document.createElement("button"); viewerNext.type = "button"; viewerNext.textContent = "→";
  viewerNext.setAttribute("aria-label", "Следующая картинка");
  viewerControls.append(viewerPrevious, viewerCounter, viewerNext); imageViewer.append(viewerControls);
  function showViewerImage(delta) {
    if (!viewerImages.length) return;
    viewerIndex = (viewerIndex + delta + viewerImages.length) % viewerImages.length;
    viewerPhoto.src = viewerImages[viewerIndex].src;
    viewerPhoto.alt = viewerImages[viewerIndex].alt || document.getElementById("image-viewer-title").textContent;
    viewerCounter.textContent = (viewerIndex + 1) + " / " + viewerImages.length;
    viewerControls.hidden = viewerImages.length < 2;
  }
  viewerPrevious.addEventListener("click", function () { showViewerImage(-1); });
  viewerNext.addEventListener("click", function () { showViewerImage(1); });
  imageViewer.addEventListener("keydown", function (event) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); event.stopPropagation(); showViewerImage(event.key === "ArrowRight" ? 1 : -1); }
  });
  window.EventGallery.swipe(viewerPhoto, showViewerImage);

  function openEventImage(item, opener) {
    imageOpener = opener;
    document.getElementById("image-viewer-title").textContent = item.label;
    viewerImages = window.EventGallery.images(item);
    viewerIndex = Number(opener.dataset.imageIndex || 0);
    showViewerImage(0);
    imageViewer.showModal();
  }
  document.getElementById("image-viewer-close").addEventListener("click", function () { imageViewer.close(); });
  imageViewer.addEventListener("click", function (event) {
    if (event.target === imageViewer || event.target.id === "image-viewer-stage") imageViewer.close();
  });
  imageViewer.addEventListener("close", function () {
    viewerPhoto.removeAttribute("src");
    viewerImages = [];
    if (imageOpener && imageOpener.isConnected) imageOpener.focus({ preventScroll: true });
    imageOpener = null;
  });

  return { imageViewer, openEventImage };
}
