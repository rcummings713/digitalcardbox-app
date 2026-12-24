const symbols = {
  qr: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M6.5 6.5h.01 M17.5 6.5h.01 M6.5 17.5h.01 M14 14h3v3h4v4 M14 20v1 M21 14h.01 M17 21h.01",
  mail: "M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2z M3 6l9 7 9-7",
  vault: "M2 4h20v4H2z M4 8v12h16V8 M10 12h4",
  heart: "M12 21 3.5 12.5C-2 6.5 6 0 12 6.5 18 0 26 6.5 20.5 12.5Z",
  cap: "M1 9l11-5 11 5-11 5z M6 12v5q6 5 12 0v-5 M22 10v7",
  cake: "M3 21v-9q0-2 2-2h14q2 0 2 2v9z M3 15q3 3 6 0 3 3 6 0 3 3 6 0 M7 10V6 M12 10V4 M17 10V6",
  play: "M7 4v16l12-8z",
  pause: "M8 5v14 M16 5v14",
  gift: "M2 8h20v4H2z M4 12v9h16v-9 M12 8v13 M12 8C2 9 4 0 9 3q2 1 3 5 1-4 3-5c5-3 7 6-3 5",
};

export function HomeIcon({ name }: { name: keyof typeof symbols }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
    stroke="currentColor" strokeWidth="1.85" strokeLinejoin="round" strokeLinecap="round"
    fill={name === "heart" || name === "play" ? "currentColor" : "none"}>
    <path d={symbols[name]} />
  </svg>;
}

export function HomeArtwork() {
  return <>
    <div className="home-sign">
      <img src="/images/wedding-welcome-small.webp"
        srcSet="/images/wedding-welcome-small.webp 600w, /images/wedding-welcome.webp 1600w"
        sizes="(max-width: 599px) 94vw, 320px" width="600" height="400" fetchPriority="high"
        alt="A wedding guest scanning a card box sign" />
      <span className="home-sign-label"><HomeIcon name="qr" /> Table QR sign</span>
      <strong>Robert &amp; Sasha’s wedding</strong>
    </div>
    <div className="home-vault" aria-hidden="true">
      <strong>Your Card Vault</strong><span>3 events</span>
      <div className="home-vault-tiles">
        <div><HomeIcon name="heart" /><b>Wedding</b>48 cards</div>
        <div><HomeIcon name="cap" /><b>Graduation</b>24 cards</div>
        <div><HomeIcon name="cake" /><b>Birthdays</b>31 cards</div>
      </div>
    </div>
    <div className="home-phone" aria-hidden="true">
      <strong>Happy birthday, Jordan!</strong>
      <span><HomeIcon name="mail" /> Personal Card</span>
      <img src="/images/occasion-birthday.webp" alt="" width="435" height="435" />
      <q>Still the life of every party since 1996!</q>
    </div>
  </>;
}
