/**
 * One Gamemaster on several clients.
 *
 * Each client of the active Gamemaster believes it is in charge, and two writing the same copy at
 * once is a server error. So one leads. The others ask before each pass whether it is still there,
 * and one of them takes over when nobody answers. Opening another client never moves the lead.
 *
 * A client that has just loaded assumes there is another one, so it asks before its first pass too.
 * On its own, that costs a Gamemaster a few seconds once, while the world is still settling.
 *
 * Knows nothing of sockets, so the awkward orderings (a stalled leader answering too late) are unit
 * tested.
 */

/**
 * How long to wait for the leader to answer before taking over. Counted from the server's receipt,
 * not from asking: a client still loading can be many seconds behind on its messages, with the
 * answer waiting among them. The receipt waits in the same queue, so it says when that has cleared.
 */
export const ANSWER_MS = 3000;

/** Ask again if there is no receipt by now: the connection dropped and took the question with it. */
export const RETRY_MS = 15000;

export class Lead {
  #id;
  #send;
  #leads = false;
  #onAnswer = null;
  #asking = null;

  /**
   * @param {string} id  This client's own id.
   * @param {(message: {from: string, ask?: true, to?: string|null}, receipt?: () => void) => void} send
   *   Sends to every other client. The server calls `receipt` once it has passed the message on.
   */
  constructor(id, send) {
    this.#id = id;
    this.#send = (message, receipt) => send({ from: id, ...message }, receipt);
  }

  /** Whether this client is the one to do the work. Immediate once it leads. */
  async isMine() {
    if ( this.#leads ) return true;
    // Calls that overlap share one question, or the answer would reach only the last of them.
    return this.#asking ??= this.#ask().finally(() => this.#asking = null);
  }

  /** Ask who leads, and take over if nobody answers. */
  async #ask() {
    let retry;
    const answered = await new Promise(resolve => {
      this.#onAnswer = resolve;
      const ask = () => this.#send({ ask: true }, () => setTimeout(resolve, ANSWER_MS, false));
      retry = setInterval(ask, RETRY_MS);
      ask();
    });
    clearInterval(retry);
    this.#onAnswer = null;
    if ( answered ) return false;
    this.#leads = true;
    this.#send({ to: null }); // the old leader may only have been slow
    return true;
  }

  /** Handle another client's message. */
  receive({ from, ask, to }) {
    if ( ask ) {
      // Between two that are both asking, the lower id wins.
      const goesFirst = this.#leads || (this.#onAnswer && (this.#id < from));
      if ( goesFirst ) this.#send({ to: from });
    }
    else if ( to === null ) {
      this.#leads = false;
      this.#onAnswer?.(true);
    }
    // An answer that comes after this client took over changes nothing: the old leader has been told.
    else if ( to === this.#id ) this.#onAnswer?.(true);
  }
}
