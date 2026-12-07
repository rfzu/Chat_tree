const shareButton = document.getElementById("share-event");
if (navigator.clipboard) {
  shareButton.hidden = false;
  shareButton.addEventListener("click", async () => {
    const status = document.getElementById("share-status");
    try {
      await navigator.clipboard.writeText(window.location.href);
      status.textContent = "Ссылка скопирована";
    } catch {
      status.textContent = "Скопируйте ссылку из адресной строки";
    }
  });
}
