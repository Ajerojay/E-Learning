type TagalogGameCopy = {
  englishTitle: string;
  levelTitleRecording: string;
  title: string;
  blurb: string;
  instruction?: string;
  recording?: string;
  selectionRecording?: string;
};

const games = {
  match: { englishTitle: "Letter Baskets", levelTitleRecording: "letterbaskets", title: "Mga Basket ng Titik", blurb: "Ilagay ang bawat mansanas sa basket na may parehong titik.", recording: "instructionsletterbaskets", selectionRecording: "introletterbaskets" },
  mama: { englishTitle: "Mama and Baby", levelTitleRecording: "mamababy", title: "Mama at Baby", blurb: "I-drag ang bawat maliit na titik papunta sa katapat nitong malaking titik.", recording: "instructionsmamababy", selectionRecording: "intromamaandbaby" },
  train: { englishTitle: "Alphabet Train", levelTitleRecording: "alphabettrain", title: "Tren ng Alpabeto", blurb: "Ilagay ang mga titik sa tren nang sunod-sunod, A, B, C.", instruction: "Magsimula sa unahan ng tren at ilagay ang mga titik nang sunod-sunod.", recording: "instructionsalphabettrain", selectionRecording: "introalphabettrain" },
  sort: { englishTitle: "Color Baskets", levelTitleRecording: "colorbaskets", title: "Mga Basket ng Kulay", blurb: "Ilagay ang bawat larawan sa basket na kapareho ng kulay nito.", recording: "instructionscolorbasket", selectionRecording: "introcolorbaskets" },
  balloons: { englishTitle: "Balloon Pop", levelTitleRecording: "balloonpop", title: "Paputukin ang mga Lobo", blurb: "Paputukin lang ang mga lobong kulay na sinabi ni Oso.", recording: "instructionsballoonpop", selectionRecording: "introballoonpop" },
  paint: { englishTitle: "Fill the Canvas", levelTitleRecording: "fillcanvas", title: "Kulayan ang Larawan", blurb: "Pumili ng kulay at kulayan ang larawan.", instruction: "Pindutin ang timba ng pintura, tapos pindutin ang larawang kukulayan.", recording: "instructionfillthecanvas", selectionRecording: "introfillthecanvas" },
  count: { englishTitle: "Count the Raindrops", levelTitleRecording: "countraindrops", title: "Bilangin ang mga Patak ng Ulan", blurb: "Pindutin ang dami ng patak na katumbas ng numerong nasa ulap.", instruction: "Pindutin ang dami ng patak na katumbas ng numerong nasa ulap, tapos pindutin ang Submit.", recording: "instructionscounttheraindrops", selectionRecording: "introcounttheraindrops" },
  feed: { englishTitle: "Feeding Time", levelTitleRecording: "feedingtime", title: "Pakainin si Oso", blurb: "I-drag ang pagkain sa plato ni Oso at magbilang nang malakas.", instruction: "Isa-isang i-drag ang pagkain mula sa basket papunta sa plato ni Oso.", recording: "instructionsfeedingtime", selectionRecording: "introfeedingtime" },
  dots: { englishTitle: "Connect the Dots", levelTitleRecording: "connectthedots", title: "Pagdugtungin ang mga Tuldok", blurb: "Pagdugtungin ang mga numerong 1 hanggang 5 para makita ang nakatagong hayop.", instruction: "Gumuhit ng linya mula 1 papuntang 2, tapos 3, at magpatuloy para makita ang nakatagong hayop.", recording: "instructionsconnectthedots", selectionRecording: "introconnectthedots" },
  house: { englishTitle: "Build the House", levelTitleRecording: "buildhouse", title: "Buuin ang Bahay", blurb: "I-drag ang bawat hugis sa tamang bubong, bintana, o pinto.", recording: "instructionsbuildthehouse", selectionRecording: "introbuildthehouse" },
  shadow: { englishTitle: "Shadow Match", levelTitleRecording: "shadowmatch", title: "Hanapin ang Anino", blurb: "I-drag ang bawat laruan papunta sa katapat nitong anino." },
  trace: { englishTitle: "Tracing the Stars", levelTitleRecording: "tracestars", title: "Sundan ang mga Bituin", blurb: "Sundan ang kumikislap na bituin sa gilid ng hugis.", instruction: "Iguhit gamit ang daliri ang gilid ng hugis. Ayos lang kung lumampas ka nang kaunti." },
  sound: { englishTitle: "Listen and Match", levelTitleRecording: "listenmatch", title: "Makinig at Magtugma", blurb: "Pindutin ang speaker at piliin ang hayop na gumagawa ng tunog." },
  beginning: { englishTitle: "Beginning Sounds", levelTitleRecording: "beginningsounds", title: "Unang Tunog", blurb: "Pakinggan ang unang tunog ng salita at pindutin ang katapat na titik.", instruction: "Tingnan ang larawan, pakinggan ang unang tunog, at pindutin ang katapat na titik." },
  vowels: { englishTitle: "The Singing Vowels", levelTitleRecording: "singingvowels", title: "Kumakantang mga Patinig", blurb: "Pindutin ang mga ibon para marinig ang A, E, I, O, U. Hanapin ang tunog na sinabi ni Oso.", instruction: "Pakinggan muna ang A, E, I, O, U. Pagkatapos, hanapin ang ibong kumakanta ng tunog na sinabi ni Oso." },
  pattern: { englishTitle: "What Comes Next?", levelTitleRecording: "whatcomesnext", title: "Ano ang Kasunod?", blurb: "Tingnan ang pagkakasunod-sunod at i-drag ang tamang larawan sa kahon." },
  size: { englishTitle: "Big vs. Small", levelTitleRecording: "bigvssmall", title: "Malaki o Maliit", blurb: "Ilagay ang malalaking bagay sa malaking kahon at ang maliliit sa maliit na kahon." },
  odd: { englishTitle: "Odd One Out", levelTitleRecording: "oddoneout", title: "Alin ang Naiiba?", blurb: "Tingnan ang mga larawan at pindutin ang naiiba sa lahat." },
} satisfies Record<string, TagalogGameCopy>;

export type ActivityGameId = keyof typeof games;

export function getTagalogGameCopy(id: ActivityGameId): TagalogGameCopy {
  return games[id];
}
