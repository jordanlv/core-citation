/* global chrome */
const DEFAULTS = {
  autoLoadAll: true,
  showPreprint: true,
  showOther: true,
  showRowBadges: true,
};

const elAutoLoad = document.getElementById('opt-autoload');
const elPreprint = document.getElementById('opt-preprint');
const elOther = document.getElementById('opt-other');
const elBadges = document.getElementById('opt-badges');

chrome.storage.sync.get(DEFAULTS, (data) => {
  elAutoLoad.checked = Boolean(data.autoLoadAll);
  elPreprint.checked = Boolean(data.showPreprint);
  elOther.checked = Boolean(data.showOther);
  elBadges.checked = Boolean(data.showRowBadges);
});

function save() {
  chrome.storage.sync.set({
    autoLoadAll: elAutoLoad.checked,
    showPreprint: elPreprint.checked,
    showOther: elOther.checked,
    showRowBadges: elBadges.checked,
  });
}

elAutoLoad.addEventListener('change', save);
elPreprint.addEventListener('change', save);
elOther.addEventListener('change', save);
elBadges.addEventListener('change', save);
