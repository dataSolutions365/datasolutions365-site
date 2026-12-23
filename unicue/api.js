/* Talks to the Unicue server on Supabase, which holds the answers and does the scoring. */
{
const URL = 'https://msefwhitwijkpwwirdvn.supabase.co/functions/v1/play';
let busy = null;

const post = body => fetch(URL, {
  method:'POST', signal:AbortSignal.timeout(12000), headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
});

globalThis.UnicueApi = {
  async call(body) {
    const r = await post(body);
    if (!r.ok) throw Error('Unicue server said ' + r.status);
    return r.json();
  },

  /* Sends each finished game. Returns true once none are left. Games that couldn't be sent stay in the list. */
  sendAll(waiting, changed) {
    return busy ??= (async () => {
      while (waiting.length) {
        const r = await post(waiting[0]);
        // 400 means the server will never accept this game, so don't keep trying it.
        if (!r.ok && r.status !== 400) return false;
        waiting.shift(); changed();
        if (!r.ok) { console.warn('Unicue: game refused'); return false }
      }
      return true;
    })().catch(() => false).finally(() => { busy = null });
  }
};
}
