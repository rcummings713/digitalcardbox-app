type Illustration = { layout: "poster" | "split" | "caption"; accent: string; scene: string };

export const greetingIllustrations: Record<string, Illustration> = {
  "birthday-candles": { layout: "poster", accent: "#e29e55", scene:
    '<path fill="#f58b61" d="M46 193Q65 165 58 128Q93 147 106 180Q121 139 109 87Q145 102 165 157Q176 115 167 64Q205 93 222 155Q249 139 238 113Q286 141 289 197Z"/><path fill="#ffcc68" d="M76 200Q114 173 142 178L174 126L205 182L251 163L268 203Z"/><rect x="46" y="197" width="246" height="62" rx="18" fill="#a85049"/><path d="M47 215Q66 232 84 211T120 211T156 211T192 211T228 211T264 211T291 211" fill="none" stroke="#ffc5af" stroke-width="8"/><path d="M25 113l17 8m262-17l-18 13M87 71l9 17m147-34l-7 21" stroke="#b6503c" stroke-width="5"/>' },
  "birthday-age": { layout: "split", accent: "#dcb849", scene:
    '<rect x="70" y="39" width="187" height="170" rx="14" fill="#fff2dc" stroke="#784d32" stroke-width="5"/><path d="M70 83h187M109 30v26m108-26v26" stroke="#784d32" stroke-width="8" stroke-linecap="round"/><path d="M92 105h143v80H92z" fill="#f4c762"/><path d="M118 130h31l-21 39m51-37c-22 20 13 40 26 17s-29-29-31-11" fill="none" stroke="#784d32" stroke-width="6" stroke-linecap="round"/><path d="M249 182l41 41m-82-42a28 28 0 1 0 0-.1" fill="none" stroke="#665533" stroke-width="9" stroke-linecap="round"/>' },
  "wedding-remote": { layout: "caption", accent: "#a8adcb", scene:
    '<path d="M40 109Q58 57 92 76Q127 91 119 125L194 161L226 132Q245 118 258 142Q273 168 247 194L205 230Q186 247 157 224L51 166Z" fill="#e7a382"/><path d="M291 87Q268 59 250 81L186 165L112 136Q89 129 81 151Q74 174 94 187L180 218Q214 227 236 202L300 127Z" fill="#8a5543"/><rect x="143" y="49" width="63" height="153" rx="21" fill="#4b4253" transform="rotate(13 175 124)"/><circle cx="177" cy="78" r="9" fill="#e88978"/><path d="M169 102h16m-8-8v16m-13 16h20m-26 17h20" stroke="#f4ddd5" stroke-width="4"/><path d="M146 36Q143 18 161 26Q174 10 181 23Q189 37 165 49Z" fill="#ab5962"/>' },
  "baby-laundry": { layout: "poster", accent: "#9cae84", scene:
    '<path d="M47 127l239 3l-24 120H78Z" fill="#a55d44"/><path d="M79 147l187 1m-181 26h176m-167 25h160m-146 23h144" stroke="#f8c78c" stroke-width="6"/><path d="M51 125q1-26 32-27q2-49 56-29q24-34 58 1q65-22 71 57" fill="#a4b9bb"/><path d="M113 92q-28-25-8-46l24 11l-5 35m86-4q22-31 7-52l-29 14l11 42" fill="#f1b09f"/><path d="M87 36q74-28 163-7" fill="none" stroke="#814c42" stroke-width="3"/>' },
  "grad-next": { layout: "caption", accent: "#8ab1a1", scene:
    '<path d="M153 144q-33-41-79-20q-48 22-53 87h169q25-45 3-67Z" fill="#386f6b"/><path d="M74 125q6-41 41-43q40 1 47 45" fill="#d39673"/><path d="M48 88l67-30l65 27l-62 25Z" fill="#2e5054"/><path d="M165 89v24" stroke="#e8a953" stroke-width="5"/><path d="M191 98q36-53 60-22q9 13 26 5q29-20 40 3q10 20-25 33q-34 9-60-5q-34 13-41-14Z" fill="#ffefcf"/><path d="M235 91q2-12 13-10q12 2 8 10q-2 5-9 6v5m0 6h.1" fill="none" stroke="#6b4838" stroke-width="4" stroke-linecap="round"/><path d="M214 162q36-31 74-36m-29 6l-18-28m27 24l26 23" fill="none" stroke="#a4775b" stroke-width="7" stroke-linecap="round"/>' },
  "retirement-plan": { layout: "split", accent: "#bd9bc2", scene:
    '<circle cx="236" cy="62" r="35" fill="#ffe2a5"/><circle cx="250" cy="50" r="34" fill="#bd9bc2"/><path d="M42 195q14-51 43-69q43-39 106 1q50-11 85 43q9 17 7 39H42Z" fill="#f3a99e"/><path d="M41 205h248v18H41Z" fill="#8e576b"/><path d="M65 185q39-36 76-8q27-36 66-22" fill="none" stroke="#fff0d4" stroke-width="13" stroke-linecap="round"/><path d="M105 119q-36-56-57-16q-10 22 35 33" fill="#dbaf84"/><path d="M178 95l18-12h-15l18-15m21-9l15-11h-12l14-12" fill="none" stroke="#754e69" stroke-width="4"/>' },
  "thanks-you": { layout: "caption", accent: "#dca490", scene:
    '<path d="M58 130q-30-42 10-55q24-5 45 15q22-31 53-21q41 16 7 65l-64 59Z" fill="#ac5966"/><path d="M134 193l97-108q11-11 25 1q13 10 2 22l-99 105Z" fill="#587269"/><path d="M221 94l24-25q21-7 37 15l14 25l-23 19l-25-21l-14 14Z" fill="#e8c38c"/><path d="M58 189l-21 19m60-1v25m-52-77l-21-6m255-84l15-31" stroke="#9a514a" stroke-width="4"/>' },
  "anniversary-fries": { layout: "poster", accent: "#e0a068", scene:
    '<path d="M97 166L73 57l27-7 27 100l-1-107h27l16 112l25-119l28 6l-18 126l25-83l27 11l-36 92" fill="#f9cc62" stroke="#ad7438" stroke-width="4"/><path d="M77 135h179l-29 112H106Z" fill="#ad5056"/><path d="M166 216q-49-28-32-52q12-13 31 6q21-21 32-6q15 24-31 52Z" fill="#ffe3aa"/><path d="M37 118l22 13m219-15l22-21M56 56l-14-20m235 3l-11 21" stroke="#8a4d39" stroke-width="5"/>' },
  "get-well-orders": { layout: "split", accent: "#91b7b0", scene:
    '<rect x="79" y="47" width="169" height="180" rx="24" fill="#946c53"/><path d="M97 64h134v143H97Z" fill="#fff2cf"/><rect x="135" y="37" width="56" height="29" rx="8" fill="#c68262"/><path d="M115 91h42m-42 13h30m-30 37h94m-94 21h94m-94 21h72" stroke="#8c6b58" stroke-width="4"/><path d="M218 127q22-40 74-19l-3 88q-40-1-62 17q-28-19-62-11l2-82q31-10 51 7Z" fill="#c87576" stroke="#724b55" stroke-width="4"/><path d="M222 134l4 72" stroke="#f3d6a9" stroke-width="3"/>' },
  "friendship-stuck": { layout: "caption", accent: "#da9b86", scene:
    '<path d="M59 129l39-72l65 20l-15 99l-67 28Z" fill="#a1b382" stroke="#45645a" stroke-width="4"/><path d="M160 137l46-56l64 30l14 74l-73 28Z" fill="#edbc77" stroke="#966e44" stroke-width="4"/><path d="M144 97q14-24 29-6q8 16-20 29m21 15q-23-7-29 11q-2 19 22 12m25 11q-22-22-34-3q-4 19 22 24" fill="none" stroke="#f8e5ba" stroke-width="8" stroke-linecap="round"/><path d="M85 131q9-17 20 0m17 0q9-17 20 0m70 22q9-17 20 0m18 0q9-17 20 0" fill="none" stroke="#504e47" stroke-width="4" stroke-linecap="round"/>' },
  "love-small": { layout: "split", accent: "#c38d9e", scene:
    '<path d="M61 148q13-71 73-65q40-38 68 0q62 3 67 65v66H61Z" fill="#d1976c"/><path d="M41 153q54-41 123-19q67-14 124 14v26q-54 18-124 1q-72 15-123-1Z" fill="#f8dfb6"/><path d="M131 118Q104 85 131 76Q147 70 159 100Q169 68 190 78Q210 90 166 130" fill="none" stroke="#925c55" stroke-width="5"/><path d="M85 182v19m41-19v19m74-19v19m38-19v19" stroke="#a96b52" stroke-width="3"/>' },
  "just-because-post": { layout: "caption", accent: "#b0b79a", scene:
    '<path d="M72 106Q72 70 113 69h89q30 3 38 36v67H72Z" fill="#aa6260"/><path d="M113 69q30 6 35 41v62H72v-66q0-36 41-37Z" fill="#794e55"/><path d="M86 121h60v48H86Z" fill="#f7deb2"/><path d="M86 122l29 24l31-25" fill="none" stroke="#aa755b" stroke-width="3"/><path d="M185 175v73m33-131l21-48h28l-13 31h-18" stroke="#8c584c" stroke-width="7" fill="#d87d63"/><path d="M51 215q33-28 65 1m120 4q26-25 46-13" stroke="#758369" stroke-width="5" fill="none"/>' },
  "congratulations-applause": { layout: "poster", accent: "#a6a9c9", scene:
    '<path d="M65 223l-29-79q-4-20 15-16l26 28l-8-64q-2-16 11-18q10-2 15 16l13 49l8-59q3-16 16-12q11 2 11 17l-6 66l16-32q11-12 23 2q5 9-4 31l-36 75Z" fill="#d28d6b"/><path d="M216 229l-32-70q-8-23 4-32q11-4 23 16l17 23l-12-61q1-15 15-16q10 0 14 17l13 40l6-49q4-16 17-12q14 4 11 20l-4 63l15-15q16-9 16 8q1 20-34 65Z" fill="#9f5d4b"/><path d="M144 43l14 25m42-34l-13 28m43-32l-11 29m-74 29l20 12m41-16l-17 17" stroke="#e8a953" stroke-width="7" stroke-linecap="round"/>' },
};

export function illustratedGreeting(key: string, paper: string) {
  const art = greetingIllustrations[key];
  if (!art) return "";
  const { layout, accent, scene } = art;
  const backdrop = {
    poster: `<path d="M0 350L400 283V560H0Z" fill="${accent}"/><path d="M0 459L400 392" stroke="${paper}" stroke-width="3" opacity=".55"/>`,
    split: `<path d="M135 0H400V560H315Q290 385 207 265Q167 110 135 0Z" fill="${accent}"/>`,
    caption: `<rect width="400" height="370" fill="${accent}"/><path d="M0 365Q200 263 400 365" fill="${paper}"/>`,
  }[layout];
  const transform = { poster: "translate(26 276) scale(1.09)", split: "translate(157 245) scale(.7)", caption: "translate(16 35) scale(1.15)" }[layout];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" width="800" height="1120"><rect width="400" height="560" fill="${paper}"/>${backdrop}<g transform="${transform}">${scene}</g></svg>`;
}
