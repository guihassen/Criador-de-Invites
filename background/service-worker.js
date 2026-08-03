const MENU_ID = "criar-invite";

console.log("[Criador de Invites] background script carregado");

// Recria o menu a cada carregamento do script (em vez de só em onInstalled),
// para funcionar de forma confiável também em recargas de extensão temporária.
chrome.contextMenus.removeAll(() => {
  chrome.contextMenus.create(
    {
      id: MENU_ID,
      title: "Criar invite deste texto",
      contexts: ["selection"]
    },
    () => {
      if (chrome.runtime.lastError) {
        console.error(
          "[Criador de Invites] erro ao criar menu:",
          chrome.runtime.lastError.message
        );
      } else {
        console.log("[Criador de Invites] menu de contexto registrado");
      }
    }
  );
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !info.selectionText) return;

  const jobId = crypto.randomUUID();
  const key = `job:${jobId}`;

  await chrome.storage.local.set({
    [key]: {
      text: info.selectionText,
      sourceUrl: tab?.url ?? null,
      createdAt: Date.now()
    }
  });

  chrome.windows.create({
    url: chrome.runtime.getURL(`editor/editor.html?job=${jobId}`),
    type: "popup",
    width: 520,
    height: 700
  });
});
