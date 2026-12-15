// Early-click guard for "Session starten" (4.12.2026). The button is a submit button inside <form id="room-form">;
// app.js (a deferred module) attaches the form's submit handler only after it has loaded. A click before that made
// the browser submit the form natively, which reloads the page and drops the guest back to an empty start page
// (seen on slow cloud Safari runners; a slow real device could hit it too). This classic script runs in <head>,
// blocks that native submit and remembers the click; app.js replays it once it is ready.
(()=>{
 document.addEventListener('submit',event=>{
  const form=event.target;
  if(!form||form.id!=='room-form'||window.__connectRoomFormReady)return;
  event.preventDefault();
  window.__connectPendingRoomSubmit={submitter:event.submitter&&event.submitter.id||null};
 },true);
})();
