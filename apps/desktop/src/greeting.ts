import type { LangCode } from "@erlangshen/contracts";
import { lunarDate } from "./lunar";
import type { Weather } from "./weather";

interface GreetingContext {
  now: Date;
  name?: string;
  weather?: Weather;
  /** The south has a rainy and a dry season instead of four seasons. */
  south?: boolean;
  lang?: LangCode;
}

interface Lines {
  holidays: Record<string, string[]>;
  times: Record<string, string[]>;
  seasons: Record<string, string[]>;
  nearTet: string[];
  weathers: Record<Weather, string[]>;
}

// Lines read well both after "Name, " and on their own with a capital letter
const LINES: Record<LangCode, Lines> = {
  vi: {
    holidays: {
      newYear: ["chúc mừng năm mới!", "năm mới, thước phim mới?", "mở màn năm mới bằng phim gì đây?"],
      tetEve: ["giao thừa này dựng phim gì?", "khép lại năm cũ bằng một thước phim nhé?"],
      tet: ["chúc mừng năm mới!", "khai xuân bằng thước phim nào?", "Tết này kể chuyện gì đây?"],
      valentine: ["hôm nay dựng một chuyện tình nhé?", "Valentine này kể chuyện đôi lứa nào?"],
      womensDay: ["8/3 này kể chuyện về người phụ nữ nào?", "một thước phim tặng phái đẹp nhé?"],
      hungKings: ["giỗ Tổ, kể một chuyện sử Việt nhé?", "về nguồn cùng thước phim nào đây?"],
      reunification: ["30/4 này dựng thước phim lịch sử nào?", "mừng ngày thống nhất, kể chuyện gì đây?"],
      labour: ["nghỉ lễ mà vẫn dựng phim à?", "1/5 thong thả, dựng phim gì nhẹ nhàng nhé?"],
      children: ["hôm nay dựng phim cho các bạn nhỏ nhé?", "1/6 rồi, xem lại hoạt hình tuổi thơ không?"],
      vuLan: ["mùa Vu Lan, kể chuyện về cha mẹ nhé?"],
      midAutumn: ["trăng rằm sáng lắm, dựng phim gì đây?", "Trung Thu này kể chuyện chú Cuội nhé?"],
      nationalDay: ["mừng Quốc khánh, dựng phim gì đây?", "2/9 này kể chuyện nước mình nhé?"],
      vnWomensDay: ["20/10 này kể chuyện về mẹ, về chị nhé?"],
      halloween: ["Halloween rồi, dựng phim kinh dị không?", "tối nay kể chuyện ma nhé?"],
      teachers: ["20/11, dựng thước phim tri ân thầy cô nhé?"],
      christmas: ["Giáng Sinh an lành!", "đêm Noel hợp với phim nào nhỉ?"],
      yearEnd: ["ngày cuối năm, nhìn lại thước phim nào?", "khép lại năm cũ bằng phim gì đây?"],
    },
    times: {
      night: ["khuya rồi, dựng nốt cảnh nào đây?", "đêm nay thức cùng thước phim nào?", "cú đêm lại dựng phim à?"],
      morning: ["chào buổi sáng!", "sáng nay dựng phim gì?", "một ngày mới, một thước phim mới?"],
      noon: ["trưa rồi, ăn gì chưa?", "nghỉ trưa với thước phim nào?"],
      afternoon: ["chiều nay dựng phim gì?", "chiều rồi, kể tiếp chuyện nào đây?"],
      evening: ["chào buổi tối!", "tối nay chiếu phim gì?", "lên đèn rồi, dựng phim thôi?"],
    },
    seasons: {
      spring: ["xuân về, kể chuyện gì mới đây?", "ngày xuân hợp với thước phim nào?"],
      summer: ["hè này dựng phim gì cho mát?", "ngày hè dài, làm hẳn phim dài nhé?"],
      autumn: ["thu sang, dựng phim gì cho tình?", "trời thu hợp với thước phim nào?"],
      winter: ["đông về, dựng phim gì cho ấm?", "mùa đông hợp phim chậm, nhỉ?"],
      rainy: ["mùa mưa, dựng phim gì đây?", "mùa này hợp phim buồn, nhỉ?"],
      dry: ["mùa nắng, dựng phim gì cho rực rỡ?", "nắng đẹp thế này, kể chuyện gì đây?"],
    },
    nearTet: ["sắp Tết rồi, dựng phim gì đây?", "Tết đến nơi rồi, kể chuyện sum họp nhé?", "cuối năm rồi, dựng phim Tết chưa?"],
    weathers: {
      storm: ["ngoài kia sấm chớp, dựng phim hành động nhé?", "trời đang giông, ở trong dựng phim thôi?"],
      rain: ["trời mưa rồi, dựng phim gì đây?", "mưa thế này hợp phim buồn, nhỉ?"],
      fog: ["sương mù giăng, kể chuyện bí ẩn nhé?"],
      hot: ["nóng quá, dựng phim gì cho mát?", "trời như đổ lửa, uống nước rồi dựng phim nhé?"],
      cold: ["trời lạnh, pha trà rồi dựng phim nhé?", "lạnh thế này hợp phim ấm áp, nhỉ?"],
      clear: ["trời đẹp thế này, kể chuyện gì đây?", "trời quang, ý tưởng có quang không?"],
      cloudy: ["trời nhiều mây, dựng phim gì đây?"],
    },
  },
  en: {
    holidays: {
      newYear: ["happy New Year!", "new year, new film?", "which film opens the year?"],
      tetEve: ["which film for New Year's Eve?", "shall we close the lunar year with a film?"],
      tet: ["happy Lunar New Year!", "which film starts the lunar year?", "what story shall we tell this Tết?"],
      valentine: ["how about a love story today?", "whose love story is it this Valentine's Day?"],
      womensDay: ["which woman's story shall we tell today?", "how about a film for the women in your life?"],
      hungKings: ["how about a story from Vietnam's history?", "which film takes us back to our roots?"],
      reunification: ["which piece of history shall we film?", "what story suits Reunification Day?"],
      labour: ["editing on a day off?", "how about something light for Labour Day?"],
      children: ["how about a film for the little ones?", "remember the cartoons you grew up with?"],
      vuLan: ["how about a story about your parents?"],
      midAutumn: ["the moon is bright, what shall we make?", "how about a tale for the Mid-Autumn Festival?"],
      nationalDay: ["what shall we make for National Day?", "which story of Vietnam shall we tell?"],
      vnWomensDay: ["how about a story about your mother or sister?"],
      halloween: ["how about a horror film?", "shall we tell a ghost story tonight?"],
      teachers: ["how about a film to thank a teacher?"],
      christmas: ["merry Christmas!", "which film suits Christmas night?"],
      yearEnd: ["which film sums up your year?", "how shall we close the year?"],
    },
    times: {
      night: ["it's late, which scene is left?", "which film keeps you up tonight?", "editing at night again?"],
      morning: ["good morning!", "what are we making this morning?", "new day, new film?"],
      noon: ["had lunch yet?", "a film over lunch?"],
      afternoon: ["what are we making this afternoon?", "which story comes next?"],
      evening: ["good evening!", "what's showing tonight?", "lights on, shall we edit?"],
    },
    seasons: {
      spring: ["spring is here, what's the new story?", "which film suits spring?"],
      summer: ["how about a cool film for summer?", "long days, how about a long film?"],
      autumn: ["how about something romantic for autumn?", "which film suits autumn?"],
      winter: ["how about a warm film for winter?", "winter suits slow films, right?"],
      rainy: ["rainy season, what shall we make?", "the season for sad films, right?"],
      dry: ["sunny season, how about something bright?", "with sun like this, which story?"],
    },
    nearTet: ["Tết is coming, what shall we make?", "Tết is close, how about a family story?", "is your Tết film ready?"],
    weathers: {
      storm: ["thunder outside, how about an action film?", "stormy out there, shall we stay in and edit?"],
      rain: ["it's raining, what shall we make?", "rain suits a sad film, right?"],
      fog: ["foggy out there, how about a mystery?"],
      hot: ["so hot, how about a cool film?", "drink some water, then shall we edit?"],
      cold: ["cold today, tea first and then a film?", "cold days suit warm films, right?"],
      clear: ["lovely weather, which story today?", "clear sky, clear ideas?"],
      cloudy: ["cloudy today, what shall we make?"],
    },
  },
};

const SOLAR_HOLIDAYS: Record<string, string> = {
  "1/1": "newYear",
  "14/2": "valentine",
  "8/3": "womensDay",
  "30/4": "reunification",
  "1/5": "labour",
  "1/6": "children",
  "2/9": "nationalDay",
  "20/10": "vnWomensDay",
  "31/10": "halloween",
  "20/11": "teachers",
  "24/12": "christmas",
  "25/12": "christmas",
  "31/12": "yearEnd",
};

const LUNAR_HOLIDAYS: Record<string, string> = {
  "1/1": "tet",
  "2/1": "tet",
  "3/1": "tet",
  "10/3": "hungKings",
  "15/7": "vuLan",
  "15/8": "midAutumn",
};

function lunarKey(date: Date): string {
  const { day, month, leap } = lunarDate(date);
  return leap ? "" : `${day}/${month}`;
}

export function holidayOn(date: Date): string | undefined {
  const tomorrow = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 12);
  return (
    LUNAR_HOLIDAYS[lunarKey(date)] ??
    (lunarKey(tomorrow) === "1/1" ? "tetEve" : undefined) ??
    SOLAR_HOLIDAYS[`${date.getDate()}/${date.getMonth() + 1}`]
  );
}

/** From New Year, when shops already put Tết decorations up, to the fifteenth of the first lunar month. */
export function isTetSeason(date: Date): boolean {
  const { day, month } = lunarDate(date);
  return (month === 1 && day <= 15) || (month >= 11 && date.getMonth() < 2);
}

export function timeOf(hour: number): string {
  if (hour < 5 || hour >= 22) return "night";
  if (hour < 11) return "morning";
  if (hour < 13) return "noon";
  return hour < 18 ? "afternoon" : "evening";
}

export function seasonOf(month: number, south = false): string {
  if (south) return month >= 5 && month <= 11 ? "rainy" : "dry";
  if (month >= 2 && month <= 4) return "spring";
  if (month >= 5 && month <= 7) return "summer";
  return month >= 8 && month <= 10 ? "autumn" : "winter";
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** A holiday always wins; otherwise time of day, season and weather have equal odds. */
export function pickGreeting({ now, name, weather, south, lang = "vi" }: GreetingContext): string {
  const lines = LINES[lang];
  const holiday = holidayOn(now);
  const beforeTet = isTetSeason(now) && lunarDate(now).month !== 1;
  const season = beforeTet ? lines.nearTet : lines.seasons[seasonOf(now.getMonth() + 1, south)];
  const line = holiday
    ? pick(lines.holidays[holiday])
    : pick(pick([lines.times[timeOf(now.getHours())], season, ...(weather ? [lines.weathers[weather]] : [])]));
  return name ? `${name}, ${line}` : line[0].toUpperCase() + line.slice(1);
}
