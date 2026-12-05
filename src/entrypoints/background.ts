export default defineBackground(() => {
  // The tools live in a full tab: a popup would close as soon as the file picker opens.
  const open = () => browser.tabs.create({ url: browser.runtime.getURL('/app.html') });
  browser.action.onClicked.addListener(() => void open());
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void open();
  });
});
