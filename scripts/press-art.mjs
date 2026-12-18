// Original press artwork for TheDigitalCardBox. Run with Node to reproduce the
// SVG plates. Keep a clear live-type area from (56, 140) to (344, 415).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const gold = "#dea94e", cream = "#fff2d2", rose = "#e96672", red = "#c52e41";
const teal = "#128675", sage = "#89bd8c", pine = "#103f3d", sky = "#8dc9df", blue = "#1654a5", navy = "#152843";
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const path = (d, fill, stroke = "none", width = 1) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line = (d, stroke, width) => path(d, "none", stroke, width);
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const box = (x, y, w, h, c, radius = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${c}"/>`;
const ring = (x,y,r,c,w=1) => `<circle cx="${x}" cy="${y}" r="${r}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
const transform = (t, body) => `<g transform="${t}">${body}</g>`;
const at = (x,y,body,s=1,a=0) => transform(`translate(${x} ${y}) rotate(${a}) scale(${s})`,body);
const radial = (n,body) => repeat(n,i => transform(`rotate(${+(i*360/n).toFixed(3)})`,body));
const leftRight = body => body + transform("translate(400 0) scale(-1 1)",body);
const ends = body => body + transform("translate(400 560) rotate(180)",body);
const outside = (ink, inset = 10, width = 1) => line(`M${inset} ${inset}H${400-inset}V${560-inset}H${inset}Z`,ink,width);
const spark = (color = gold) => path("M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12",color);
const heart = path("M0 26C-12 13-33 0-29-16Q-21-40 0-18Q22-40 29-16C33 0 12 13 0 26",red);
const leaf = (color,vein=cream) => path("M0 0Q-25-23 0-48Q24-19 0 0",color)+line("M0 0Q-5-27 0-42M-1-13L5-23M-2-24L-7-29",vein,1.1);
const daisy = (c,center=gold) => radial(9,path("M0 0C-24-34 23-35 0 0",c))+dot(0,0,8,center)+radial(8,dot(0,5,1,pine));
const rosebud = (c,c2) => radial(6,dot(0,-14,13,c))+radial(6,path("M-9-9Q-18-27 9-19Q0-19-9-9",c2))+
  dot(0,0,14,c2)+line("M-5 9C-18-6 8-18 10-3S-10 10-4-1Q-1-6 3-1",c,3);
const star = (c,c2) => radial(8,path("M0-32L8-8L0 0L-8-8Z",c,c2))+dot(0,0,6,c2);
const defs = (id,body) => `<defs><g id="${id}">${body}</g></defs>`;
const use = (id,x=0,y=0,s=1,a=0) => `<use href="#${id}" transform="translate(${x} ${y}) rotate(${a}) scale(${s})"/>`;
const plates = {};
function plate(name,body){
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" width="800" height="1120" stroke-linecap="round" stroke-linejoin="round">\n${body}\n</svg>\n`;
  const file = "press-"+name+"-v1.svg";
  const url = new URL("../public/templates/studio/"+file,import.meta.url);
  if (process.argv.includes("--check")) {
    if (readFileSync(url,"utf8") !== svg) throw new Error(file+" differs from the illustration source");
  } else writeFileSync(url,svg);
  plates[file] = createHash("sha256").update(svg).digest("hex");
}

// A single mark, plenty of paper and no decorative frame.
plate("ever",at(200,105,heart,.53,-10)+line("M167 401q33-5 66 0",red,1.6));
plate("wish",at(200,87,path("M0-29Q-24 0 0 7Q20 3 0-29",gold)+path("M1-12Q-10 6 1 5Q8 4 1-12",red))+
  box(196,100,8,30,rose,4)+line("M196 110l8-5m-8 16l8-5",cream,2));
plate("tie",at(200,99,line("M-68 7C-36-6 28-9 23 15C17 45-29-13-10-21C22-35-7 41-25 17C-41-7 33-18 68 8",gold,3)));
plate("inkdrop",at(200,98,path("M0-26L-19 13L-10 30H10L19 13Z",blue)+line("M0-26V8",cream,2)+dot(0,7,3,cream))+line("M147 432q53-3 106 0",blue,1.8));
plate("dawn",at(200,118,path("M-26 0A26 26 0 0 1 26 0",gold)+line("M-43 0H43",pine,2)+
  repeat(7,i=>at(0,0,line("M0-34V-41",gold,2),1,i*24-72))));
plate("olive",at(200,98,line("M-34 31L38-30",pine,2)+path("M6-5Q-28 4-29-25Q-8-26 6-5",teal)+
  path("M-9 10Q14 41 30 10Q14 0-9 10",sage)+dot(18,-16,11,pine)+dot(14,-20,2.5,sage)));

// Festive spot illustrations.
const stocking = path("M-19 0H19V57Q19 74 0 74H-37Q-57 53-30 44L-19 43Z",red)+
  box(-22,-7,44,19,cream,4)+path("M-42 48q15 8 12 26h-7q-16-12-5-26M19 49Q2 54 8 73Q19 69 19 57",sage)+at(0,29,spark(cream));
plate("stockings",line("M25 32Q200 88 375 32",gold,2)+repeat(3,i=>at(110+90*i,i===1?59:53,stocking,.87,[-14,6,19][i]))+
  repeat(11,i=>at(42+i*32,442+i%3*20,spark(i%2?sage:gold),i%2?.48:.8)));
plate("dinner",at(200,74,dot(0,0,62,teal)+dot(0,0,54,cream)+ring(0,0,42,teal,1.5)+
  at(0,10,leaf(red),.85,35)+at(0,14,leaf(gold),1,-32)+line("M-95-41v28q10 15 20 0v-28m-10 0v83M85 42v-83q-19 23-7 37h7",pine,5))+
  box(91,454,218,6,teal)+box(103,467,194,2,gold));
const mandarin = dot(0,0,39,"#ff9934")+path("M0-34Q1-62 34-57Q36-35 0-34",teal)+line("M0-34l-9-18",pine,4)+
  path("M-30-8Q-35 4-28 12M-27-15l4-4","none",cream,4)+repeat(7,i=>dot(14+i%3*5,-7+i*4,1.4,red));
plate("mandarin",at(162,87,mandarin,1,-30)+at(240,97,mandarin,.87,15)+at(200,464,star(gold,cream),.72));

// Book-jacket florals. The side branches echo the flowers at either end.
function floral(c1,c2,foliage,spot,center){
  return defs("floret",spot)+defs("leaf",leaf(foliage,c2))+
    outside(c1,11,2)+outside(c1,18,.7)+
    ends(leftRight(line("M25 195Q30 51 138 61Q170 65 200 22M27 146Q82 113 88 84",foliage,3)+
      use("leaf",34,138,.75,-28)+use("leaf",58,84,1.06,-39)+use("leaf",103,61,.97,-28)+
      use("leaf",115,63,1.03,143)+use("leaf",140,62,.93,37)+use("leaf",50,125,.89,99)+
      use("floret",37,46,.84)+use("floret",91,81,1.28)+use("floret",152,45,.65)+use("floret",32,157,.62)+
      at(124,121,spark(c1),.7)+at(64,27,spark(c1),.58)+at(46,93,spark(c1),.55)))+
    leftRight(line("M27 165Q41 200 30 245T30 328T27 395",foliage,1.6)+
      repeat(7,i=>use("leaf",29+(i%3)*3,214+i*28,.53,i%2?35:-35))+use("floret",30,281,.72))+
    ends(at(200,88,center));
}
plate("hollyhock",floral(teal,cream,pine,rosebud(rose,red),daisy(cream,red)+ring(0,0,38,red,1.2)+radial(14,dot(0,-34,2,red))));
plate("toile",floral("#b13240",cream,"#b13240",daisy("#c83248",cream),heart+line("M-36-21L0-36L36-21M-24 14L0 37L24 14",red,1.6)));
const orange = dot(0,0,29,"#d96a25")+dot(0,0,25,cream)+radial(9,path("M0 0L-7-20Q0-25 7-20Z",gold,cream,1.4))+dot(0,0,3,cream);
plate("grove",floral(gold,sage,teal,orange,daisy(cream,gold)+radial(6,at(0,-33,spark(cream),.5))));
const bee = path("M0 1C-54-2-21-45 0-7C21-45 54-2 0 1",cream,pine,1.6)+
  path("M0-18Q25 1 0 29Q-25 1 0-18",gold,pine,2)+dot(0,-15,8,pine)+
  line("M-11-3H11M-11 8H11M-7 18H7",pine,5)+line("M-2-17Q-2-26-10-29M2-17Q2-26 10-29",pine,2);
plate("honey",floral("#bc7e22",cream,"#588157",daisy(cream,"#dd7823"),bee+ring(0,0,39,"#bc7e22",2)));

// Folk birds and curling stems, cut from two contrasting inks.
const swallow = path("M-4 32Q15 24 15-3L38-44Q15-41-5-20Q-40-68-58-65Q-55-26-25-6L-49 15L-18 8Q-21 28-4 32",navy)+
  path("M-10 6Q11 3 8-12Q31-2 23 17Q7 42-14 28",rose)+path("M25 11L38 15L24 18",gold)+dot(15,11,3,cream)+
  repeat(4,i=>line(`M${-49+i*7} ${-52+i*9}q4 15 19 21`,sky,2))+line("M-18-9Q-3-6 7-21M-16-4Q-2 0 5-13",cream,1.4);
plate("refrain",outside(red,10)+outside(red,15)+ends(leftRight(
  at(120,87,swallow,1.04,-10)+at(44,42,daisy(rose),.87)+at(46,136,heart,.5)+
  at(168,38,leaf(teal),.64,131)+at(170,127,leaf(teal),.57,-92)+line("M24 70Q65 80 48 111M121 24Q154 15 180 40",teal,2))+
  at(200,85,heart,1.12)+at(200,84,spark(cream)))+
  leftRight(repeat(6,i=>at(33,181+40*i,i%2?daisy(rose):leaf(pine),.55,i%2?0:22))));
const finch = path("M-52 15L-11 0C-2-57 45-40 41-10Q37 42-16 11L-49 27Z",sky,navy,1.7)+
  path("M-11 0Q30-21 21 2Q4 24-11 0",teal)+path("M40-19L55-14L40-10",gold)+dot(27,-21,4,navy)+
  line("M1 17v13m11-12v12M-4 1L8 6M1-4L15 0",navy,2.5)+path("M11-31Q30-55 40-24",rose);
plate("finch",defs("sprig",leaf("#247463"))+ends(
  leftRight(at(134,82,finch,1.09)+at(48,63,daisy(rose),1.24)+at(79,26,daisy(cream),.6)+
    line("M6 194Q17 92 80 106Q133 125 200 105M26 129Q4 83 58 36",pine,2)+use("sprig",66,105,.88,-88)+
    use("sprig",45,107,.92,132)+use("sprig",81,104,.96,-14)+use("sprig",161,110,.59,118)+use("sprig",120,113,.59,-130))+
  at(200,54,daisy(red),.75))+leftRight(repeat(10,i=>use("sprig",22,165+i*28,.68,i%2?-32:53))));
const monarch = leftRightWing();
function leftRightWing(){
  const wing = path("M0 0Q-20-33-56-38Q-65-14-35 2Q-45 26-24 32Q-10 37 0 0",navy)+
    path("M-5-4L-46-31Q-56-15-26-4ZM-4 2L-26 3Q-36 24-20 23Z","#fa9939")+
    line("M-3-3L-46-22M-7 3L-26 15",navy,1.8)+repeat(5,i=>dot(-53+i*3,-29+i*5,1.6,cream))+dot(-24,27,2,cream)+line("M0-8L-7-18",navy,2);
  return wing+transform("scale(-1 1)",wing)+box(-3,-10,6,30,navy,3);
}
plate("mariposa",defs("wing",monarch)+defs("bud",rosebud("#dc738a","#962953"))+
  ends(leftRight(line("M5 214Q23 70 160 40",gold,2)+use("bud",32,108,.96)+use("bud",77,41,1.13)+
    use("bud",14,42,.75)+use("wing",111,93,.59,-18)+at(58,135,spark())+at(125,26,spark(),.65)))+
  use("wing",200,68,1.04)+use("wing",200,483,.78,18)+leftRight(repeat(5,i=>at(31,166+i*55,spark(),i%2?.43:.79))));

// Two asymmetric botanical plates.
const wisteria = repeat(7,i=>at(0,i*7,
  path(`M0 4Q${-34+i*4}-16 -2-5Q${34-i*4}-16 0 4`,["#493977","#8062b4","#bc94d5"][Math.floor(i/3)]),1,i%2?8:-8));
plate("arbour",defs("flower",wisteria)+defs("sprig",leaf("#4b7856"))+
  ends(line("M-28 61Q80-9 200 26T428 6",pine,4)+
    repeat(19,i=>use("sprig",i*22,27+Math.round(12*Math.sin(i)),.95,60+41*(i%3)))+
    repeat(13,i=>use("flower",14+i*31,31+(i*23)%27,1+(i%3)*.26,i%2?9:-6))+
    leftRight(line("M14 39Q53 82 26 154T14 281",pine,2)+use("flower",25,104,1.48,2)+use("flower",18,154,.89,-8)+
      repeat(4,i=>use("sprig",19,195+i*26,.65,i%2?-29:40)))));
const fern = line("M0 0Q-10-59 0-125",pine,2)+repeat(12,i=>at(-Math.sin(i/12*Math.PI)*5|0,-9*i-8,
  path("M0 0Q-28 1-30-24Q-10-22 0 0","#34785d")+path("M0 0Q29-4 31-24Q9-18 0 0","#83a079"),+(1.2-i*.075).toFixed(2)));
plate("bracken",defs("fern",fern)+outside("#9fa784",17)+ends(
  use("fern",13,15,1.5,114)+use("fern",13,20,1.48,159)+use("fern",115,43,1,105)+
  use("fern",60,65,.83,126)+use("fern",376,16,1.3,-112)+use("fern",386,25,1.25,-158)+
  at(48,53,daisy(cream),1.1)+at(356,56,daisy(cream),.7)+at(76,85,daisy(gold),.44)));

// Ornamental tilework and seasonal lights.
function tileBorder(id,body){
  return defs(id,body)+ends(repeat(10,i=>use(id,20+40*i,20))+repeat(12,i=>use(id,20,60+i*40)))+outside(gold,44);
}
const petal = path("M0 0Q-29-36 0-64Q29-36 0 0",red,gold,1.6)+
  path("M0-15Q-14-32 0-51Q14-32 0-15",rose)+dot(0,-35,4,cream);
const lotus = radial(12,petal)+radial(12,at(0,0,petal,.63,15))+radial(16,dot(0,-22,2,gold))+at(0,0,star(gold,cream),.56);
plate("rangoli",tileBorder("motif",at(0,0,star(gold,red),.58)+dot(0,0,4,cream))+
  ends(at(200,44,lotus,1.5)+leftRight(at(77,77,lotus,.61)+at(126,113,spark())+at(70,139,spark(),.61))));
const tile = box(-20,-20,40,40,"#12556b")+radial(4,path("M-20-20H-6L0-10L6-20H20L8-8L-8-8Z",teal,gold,.9))+
  at(0,0,star(cream,gold),.4)+dot(0,0,3,navy);
plate("lattice",tileBorder("t",tile)+ends(
  line("M45 174Q47 109 108 117Q101 77 155 82L200 50L245 82Q299 77 292 117Q353 109 355 174",gold,2)+
  leftRight(at(76,78,star(gold,cream),.75)+at(125,65,spark(),.7)+at(62,123,spark(),.56))+
  at(200,97,path("M7-28A28 28 0 1 0 29 10A25 25 0 0 1 7-28",gold)+at(9,-10,spark(cream),.72))));
const tulip = path("M0 0C-28-8-13-22-22-38Q-9-36-6-28L0-48L6-28Q9-36 22-38Q13-22 0 0",blue)+
  path("M0-3Q-11-23 0-34Q11-23 0-3",sky)+line("M0 0Q-40-47-45-23Q-46-6-32-17M0 0Q40-47 45-23Q46-6 32-17",blue,2);
plate("delft",tileBorder("china",ring(0,0,18,blue,1.4)+at(0,0,daisy(blue,sky),.57)+radial(4,dot(15,15,2,blue)))+
  ends(leftRight(at(94,91,tulip,.76,135)+at(144,95,tulip,.74,-25)+at(87,114,spark(blue),.61))+
    at(200,120,tulip,1.32)+line("M112 125Q162 110 200 128Q238 110 288 125",blue,2)));
const clover = radial(3,at(0,-15,heart.replaceAll(red,teal),.46))+dot(0,0,5,gold);
const knot = path("M-20-7C10-7 7 17 0 17S-10-7 20-7M-20 7C10 7 7-17 0-17S-10 7 20 7","none",gold,3.7);
plate("kells",outside(gold,4,3)+outside(gold,48,2)+defs("k",knot)+ends(
  repeat(8,i=>use("k",60+i*40,26))+repeat(12,i=>use("k",26,60+i*40,1,90))+
  leftRight(at(26,26,clover,.76)+at(89,90,clover,.75,-22)+at(131,73,spark()))+
  at(200,89,ring(0,0,43,gold,2)+clover+line("M-31 26Q2 6 0-1",teal,4),1.06)));
const flame = path("M0 0Q-13-7 0-21Q12-5 0 0",gold)+path("M0 0Q-6-3 0-12Q6-2 0 0",cream);
plate("oil",outside(gold,11,2)+outside(sky,17)+leftRight(repeat(14,i=>at(34,57+i*34,i%3?spark(sky):star(gold,sky),i%3?.52:.41)))+
  at(200,29,repeat(9,i=>at((i-4)*26,i===4?0:23,flame+box(-4,1,8,16,cream,2)))+
    repeat(4,i=>line(`M-${26*(i+1)} 39Q-${26*(i+1)} ${49+i*11} 0 ${49+i*11}Q${26*(i+1)} ${49+i*11} ${26*(i+1)} 39`,gold,3))+
    line("M0 18V103M-29 103H29M-17 97H17",gold,4))+
  at(200,488,radial(2,path("M0-48L42 24H-42Z","none",gold,3))+ring(0,0,54,sky)+radial(24,dot(0,58,1.7,cream)))+
  leftRight(repeat(4,i=>at(65+18*i,486,spark(),.63))));

// Celebrations and Deco fanlights.
const burst = (c1,c2) => radial(18,line("M0-21v-39",c1,2)+dot(0,-70,2.7,c2)+at(0,0,line("M0-13v-28",c2,1.2)+dot(0,-50,2,c1),1,10))+
  radial(8,dot(0,-9,2,cream))+dot(0,0,3,c2);
plate("pyro",defs("fire",burst(rose,cream))+defs("ice",burst(sky,gold))+
  use("fire",82,78,1.12)+use("ice",225,36,1.28)+use("fire",338,83,.79)+
  use("ice",50,506,1.03)+use("fire",173,475,.93)+use("ice",320,533,1.45)+
  leftRight(repeat(13,i=>at(22+(i%3)*10,147+i*22,spark(i%3?cream:rose),.28+.12*(i%4)))));
const fan = path("M0 0L-57-57A80 80 0 0 1 57-57Z",navy,gold,2)+
  repeat(15,i=>at(0,0,line("M0 0V-78",gold,i%2?.9:2.3),1,-42+6*i))+
  path("M0 0L-23-47L0-62L23-47Z",teal,gold,2)+path("M0 0L-9-40L0-52L9-40Z",gold);
plate("arcade",defs("fans",fan)+outside(gold,11)+outside(gold,16,3)+outside(gold,22)+
  ends(leftRight(use("fans",88,111,1,-10)+use("fans",26,157,.63,-12)+
    line("M37 259V165L97 105H147L200 52M43 238V173L104 112H154L200 66",gold,2))+
    use("fans",200,120,1.46)+at(200,120,spark()))+leftRight(at(38,280,spark(),1.18)));
const record = dot(0,0,68,navy)+repeat(10,i=>ring(0,0,29+i*4,i%2?"#884d91":"#473568",.9))+
  path("M-5-5L-61-28Q-49-55-26-62L0-5L60 32Q48 56 17 65Z","#ffffff20")+
  dot(0,0,27,rose)+ring(0,0,21,cream)+dot(0,0,5,cream);
plate("jukebox",defs("disc",record)+ends(
  repeat(6,i=>line(`M-10 ${41+12*i}Q140 ${134+9*i} 260 ${46+12*i}T430 ${60+i*12}`,[rose,gold,sky][i%3],9))+
  use("disc",105,55,1.24,-20)+use("disc",310,92,.74,28)+at(220,45,spark(cream),1.4))+
  leftRight(repeat(8,i=>at(27,174+31*i,spark([rose,gold,sky][i%3]),.5+.33*(i%3)))));
const scallop = path("M-40 0A40 40 0 0 1 40 0",blue,cream)+repeat(5,i=>line(`M-${6+i*6} 0a${6+i*6} ${6+i*6} 0 0 1 ${12+i*12} 0`,sky,2));
plate("tides",defs("wave",scallop)+repeat(5,i=>repeat(7,j=>use("wave",j*80-40*(i%2),460+i*28)))+
  dot(200,81,47,"#e87549")+leftRight(repeat(7,i=>line(`M-6 ${45+i*11}Q53 ${27+i*11} 145 ${52+i*11}`,blue,2)))+
  leftRight(repeat(8,i=>at(22,163+i*31,i%2?dot(0,0,4,blue):spark(blue),.6)))+outside(navy,10));
const compass = ring(0,0,68,gold,2)+ring(0,0,56,gold)+radial(48,line("M0-64V-60",gold))+
  radial(8,path("M0 0L-9-21L0-56L9-21Z",cream,gold)+path("M0 0L0-56L9-21Z",teal))+
  radial(4,path("M0 0L-11-17L0-63L11-17Z",red,gold)+path("M0 0V-63L11-17Z",cream))+dot(0,0,6,gold);
plate("atlas",defs("rose",compass)+outside(gold,14,2)+outside(gold,21)+
  ends(use("rose",200,70,.98)+leftRight(
    repeat(6,i=>line(`M25 ${53+9*i}Q80 ${13+9*i} 125 ${51+9*i}`,sky))+
    line("M30 196V122Q92 119 126 86M36 214V128Q98 123 128 91",gold)+at(81,53,spark(cream))+
    repeat(5,i=>dot(30,224+i*12,2,gold)))));
const house = (c,roof) => box(0,0,80,111,c)+path("M-3 1L40-26L83 1Z",roof)+box(12,-28,9,19,roof)+
  box(27,57,26,54,roof)+dot(45,85,2,gold)+box(32,63,16,10,cream)+
  repeat(4,i=>at(8+i*17,13,box(0,0,13,26,cream)+box(2,3,9,19,navy)+line("M6 1V25M0 12H13",cream,1.5)))+
  repeat(2,i=>at(7+i*52,61,box(0,0,14,26,cream)+box(2,3,10,19,navy)+line("M7 2V24M0 13H14",cream,1.5)))+
  repeat(8,i=>box(2+i*10,44,6,4,roof));
plate("terrace",repeat(5,i=>at(i*80,449,house([red,teal,gold,rose,blue][i],i%2?pine:navy)))+
  at(200,73,ring(0,-18,28,gold,7)+ring(0,-18,13,gold,3)+line("M0 11V61M0 40H21V53H12",gold,7),.94,40)+
  leftRight(at(96,81,leaf(teal),1,-45)+at(129,104,leaf(sage),.8,-128)+
    line("M19 425V130Q78 68 129 106",pine,2)+repeat(7,i=>at(20,170+i*35,leaf(teal),.56,i%2?42:-22))));

const book = (c,w,h) => box(0,-h,w,h,c,3)+repeat(2,i=>at(0,-h+8+i*(h-22),box(0,0,w,3,gold)+box(0,6,w,1,gold)))+
  box(4,-h+23,w-8,22,cream,1)+line(`M7 ${-h+30}h${w-14}m0 6h-${w-14}`,navy,1.5)+
  at(w/2,-28,spark(gold),.5);
plate("scholar",repeat(14,i=>at(-3+i*29,557,book([blue,red,teal,navy,"#82444a"][i%5],27,91+(i*19)%39)))+
  box(0,553,400,7,gold)+at(200,70,path("M0 0Q-40-30-90-17V36Q-37 25 0 53Q38 25 90 36V-17Q40-31 0 0Z",cream,navy,3)+
  line("M0 0V48",navy,2)+repeat(7,i=>line(`M-78 ${-7+5*i}q37-5 68 10m20 0q31-15 68-10`,navy))+
  path("M31 43v-54l12-2v55l-6-5Z",red))+
  leftRight(repeat(12,i=>at(30,67+i*30,i%3?leaf(teal):spark(),.67,i%2?47:-24))));
const moon = path("M24-57A62 62 0 1 0 51 35A58 58 0 0 1 24-57",gold)+dot(-23,10,3,navy)+
  line("M-33-6Q-26-12-19-6M-23 24q5 8 16 4",navy,2)+dot(-35,22,6,rose);
plate("moonrise",at(202,78,moon,.94,-21)+leftRight(
  line("M-4 56L51 81L103 33L114 113L32 159L46 192L18 235L34 319L19 393L92 450L70 513L145 550",sky,1.3)+
  [[51,81],[103,33],[114,113],[32,159],[46,192],[18,235],[34,319],[19,393],[92,450],[70,513]].map(([x,y],i)=>at(x,y,spark(i%2?cream:gold),.7+.38*(i%3))).join("")+
  repeat(24,i=>dot(8+(i*27)%31,38+i*20,i%3+1,cream)))+
  at(200,479,radial(12,at(0,-58,spark(),.48))+at(0,0,star(gold,cream),1.46))+
  repeat(10,i=>dot(21+i*40,557,34,sky))+repeat(9,i=>dot(41+i*40,570,32,cream)));
plate("circus",repeat(10,i=>path(`M200-40L${i*40} 91a20 20 0 0 0 40 0Z`,i%2?cream:red))+
  box(0,0,400,32,red)+leftRight(path("M0 0H97Q95 99 38 160Q28 249 49 336L22 443H0Z",red)+
  line("M78 0Q79 107 27 162Q16 285 39 340M48 0Q50 116 18 158Q-2 249 13 404","#872638",4))+
  outside(gold,12,2)+ends(repeat(21,i=>dot(20+i*18,14,4,cream)))+
  repeat(10,i=>at(40*i,447,box(0,0,40,120,i%2?red:cream)+path("M0 0L20-25L40 0L20 25Z",gold)+at(20,57,star(i%2?cream:red,gold),.57)))+
  box(0,533,400,27,red)+repeat(21,i=>dot(20+i*18,546,4,cream)));

const manifest = JSON.stringify({
  creator: "TheDigitalCardBox Studio",
  method: "Original SVG illustrations drawn in code with AI assistance. All lettering is live.",
  source: "scripts/press-art.mjs",
  license: "/templates/studio/LICENSE.txt",
  sha256: plates,
}, null, 2)+"\n";
const manifestPath = new URL("../docs/licensing/press-v1.json",import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(manifestPath,"utf8") !== manifest) throw new Error("Press register does not match source");
} else writeFileSync(manifestPath,manifest);
