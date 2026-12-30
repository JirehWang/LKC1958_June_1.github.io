/**
 * OfficialMemberDB.js - 獨立「會員名單」與編號對應鎖定邏輯
 * 
 * 獨立工作表名稱：'會員名單'
 * 欄位 Schema：
 *   A=會員姓名 B=類別代碼 C=類別名稱 D=會友編號 E=對應狀態 F=具和會表決權 G=居住本地 H=備註
 */

const OFFICIAL_MEMBER_SHEET = '會員名單';

const INITIAL_OFFICIAL_MEMBERS_GAS = [
  {
    "seq": 1,
    "name": "余威達",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 2,
    "name": "李書範",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 3,
    "name": "陳姿曄",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 4,
    "name": "李玉媛",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 5,
    "name": "王以勒",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 6,
    "name": "李政彥",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 7,
    "name": "黃四真",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 8,
    "name": "李麗梁",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 9,
    "name": "李宗蓉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 10,
    "name": "李智強",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 11,
    "name": "周倩如",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 12,
    "name": "李栩然",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 13,
    "name": "姚尚彣",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 14,
    "name": "林王祥",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 15,
    "name": "林潘英嬌",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 16,
    "name": "林建男",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 17,
    "name": "林彥旭",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 18,
    "name": "林志玲",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 19,
    "name": "林宏修",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 20,
    "name": "洪文香",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 21,
    "name": "杜文心",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 22,
    "name": "林恩予",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 23,
    "name": "林恩加",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 24,
    "name": "林德修",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 25,
    "name": "林豐仁",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 26,
    "name": "林吳瑞惠",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 27,
    "name": "林致真",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 28,
    "name": "吳莉珺",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 29,
    "name": "林秋惠",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 30,
    "name": "林祥山",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 31,
    "name": "卓宜萱",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 32,
    "name": "林勝豪",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 33,
    "name": "林宥蓁",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 34,
    "name": "姚秀純",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 35,
    "name": "林雅蘭",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 36,
    "name": "林慧敏",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 37,
    "name": "林霞玲",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 38,
    "name": "林佳和",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 39,
    "name": "簡翊妃",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 40,
    "name": "徐嘉均",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 41,
    "name": "劉曉帆",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 42,
    "name": "徐建庭",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 43,
    "name": "呂美齡",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 44,
    "name": "吳  順",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 45,
    "name": "吳協駿",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 46,
    "name": "吳佩達",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 47,
    "name": "邱永祥",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 48,
    "name": "葉美麟",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 49,
    "name": "陳邱珍雅",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 50,
    "name": "邱怡雯",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 51,
    "name": "邱宏寧",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 52,
    "name": "邱以諾",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 53,
    "name": "邱亞拿",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 54,
    "name": "邵信成",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 55,
    "name": "江惠翎",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 56,
    "name": "曾明晴",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 57,
    "name": "周淑芬",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 58,
    "name": "曾阿玉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 59,
    "name": "曾美怡",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 60,
    "name": "曾郁傑",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 61,
    "name": "張可恩",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 62,
    "name": "曾啟瑞",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 63,
    "name": "吳淑娟",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 64,
    "name": "曾宇璿",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 65,
    "name": "曾宇軒",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 66,
    "name": "朱瑞君",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 67,
    "name": "周碧珠",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 68,
    "name": "蔡光喻",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 69,
    "name": "姚潘美月",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 70,
    "name": "姚毅君",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 71,
    "name": "張心力",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 72,
    "name": "賴鳳如",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 73,
    "name": "張莉苓",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 74,
    "name": "張羽茨",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 75,
    "name": "張素晶",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 76,
    "name": "張李金嬌",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 77,
    "name": "張嘉鴻",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 78,
    "name": "張嘉慧",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 79,
    "name": "張嘉琪",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 80,
    "name": "張淑玲",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 81,
    "name": "趙享德",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 82,
    "name": "楊美娉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 83,
    "name": "趙子翔",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 84,
    "name": "趙子銘",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 85,
    "name": "陳嘉弘",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 86,
    "name": "李貞怡",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 87,
    "name": "陳以諾",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 88,
    "name": "陳載明",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 89,
    "name": "張宛瑜",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 90,
    "name": "陳麗凰",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 91,
    "name": "陳天成",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 92,
    "name": "朱玉玲",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 93,
    "name": "陳宮姿",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 94,
    "name": "陳美如",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 95,
    "name": "陳麗玲",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 96,
    "name": "陳玉嬌",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 97,
    "name": "陳雅玲",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 98,
    "name": "呂筠恩",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 99,
    "name": "王僥賢",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 100,
    "name": "林慧鈴",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 101,
    "name": "楊孟宗",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 102,
    "name": "何欣儀",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 103,
    "name": "楊志川",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 104,
    "name": "林穗美",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 105,
    "name": "蔡妍媚",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 106,
    "name": "董忠信",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 107,
    "name": "譚麗萍",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 108,
    "name": "董欣瑋",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 109,
    "name": "鮑克亮",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 110,
    "name": "黃美惠",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 111,
    "name": "李依欣",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 112,
    "name": "黃宗仁",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 113,
    "name": "林玉鳳",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 114,
    "name": "黃慈恩",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 115,
    "name": "黃瑋茹",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 116,
    "name": "黃芸萱",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 117,
    "name": "黃雪貞",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 118,
    "name": "黃瑞香",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 119,
    "name": "黃千凌",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 120,
    "name": "黃火環",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 121,
    "name": "謝育倫",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 122,
    "name": "出如玉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 123,
    "name": "謝汯叡",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 124,
    "name": "徐世賢",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 125,
    "name": "林惠如",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 126,
    "name": "徐聆",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 127,
    "name": "黃志偉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 128,
    "name": "李姿瑩",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 129,
    "name": "王亭芳",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 130,
    "name": "楊承恩",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 131,
    "name": "沈美華",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 132,
    "name": "洪淑錦",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 133,
    "name": "安志明",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 134,
    "name": "鄭巧青",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 135,
    "name": "安語辰",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 136,
    "name": "安語晴",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 137,
    "name": "蘇盈云",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 138,
    "name": "林伯穎",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 139,
    "name": "薛彩霞",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 140,
    "name": "林玉瑛",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 141,
    "name": "謝蕙美",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 142,
    "name": "許瓊今",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 143,
    "name": "許乃懿",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 144,
    "name": "侯明位",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 145,
    "name": "鄭佩玲",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 146,
    "name": "羅綸松",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 147,
    "name": "林巧燕",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 148,
    "name": "羅馨惠",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 149,
    "name": "蔡政利",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 150,
    "name": "黃瓊瑤",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 151,
    "name": "劉竭輝",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 152,
    "name": "謝玲玉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 153,
    "name": "駱昆宏",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 154,
    "name": "駱王敏惠",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 155,
    "name": "賴貴珍",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 156,
    "name": "阮俊誼",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 157,
    "name": "阮俊德",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 158,
    "name": "賴建志",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 159,
    "name": "韓梅珍",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 160,
    "name": "賴聖鵑",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 161,
    "name": "柯裕",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 162,
    "name": "陳希潔",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 163,
    "name": "鄧偉雄",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 164,
    "name": "甘淑蘭",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 165,
    "name": "賴儒平",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 166,
    "name": "葉麗莉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 167,
    "name": "秦天財",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 168,
    "name": "張秀枝",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 169,
    "name": "賴秀美",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 170,
    "name": "潘永興",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 171,
    "name": "潘惠卿",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 172,
    "name": "潘書妤",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 173,
    "name": "徐浩翔",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 174,
    "name": "潘家茵",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 175,
    "name": "粟鳴鶼",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 176,
    "name": "盧芸芸",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 177,
    "name": "卓志傑",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 178,
    "name": "劉香蘭",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 179,
    "name": "紀榮源",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 180,
    "name": "羅彩珍",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 181,
    "name": "盧文雄",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 182,
    "name": "劉秋燕",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 183,
    "name": "蔡君宜",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 184,
    "name": "游承諭",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 185,
    "name": "林芝青",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 186,
    "name": "鄭偉均",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 187,
    "name": "羅采穎",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 188,
    "name": "楊筱雯",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 189,
    "name": "劉美真",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 190,
    "name": "羅素寬",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 191,
    "name": "蔡旻蓉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 192,
    "name": "張莉莉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 193,
    "name": "謝育淇",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 194,
    "name": "張宇",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 195,
    "name": "林癸臻",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 196,
    "name": "謝麗玉",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 197,
    "name": "蘇宏洵",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 198,
    "name": "蘇宏光",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 199,
    "name": "徐詩淳",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 200,
    "name": "蔡懿軒",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 201,
    "name": "張秝螢",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 202,
    "name": "余筱雯",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 203,
    "name": "褚桂錡",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 204,
    "name": "楊小貞",
    "category_code": "CAT_1",
    "category_name": "1. 應到會員",
    "voting_rights": true,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 1,
    "name": "李欣諭",
    "category_code": "CAT_2",
    "category_name": "2. 準會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 2,
    "name": "王薇",
    "category_code": "CAT_2",
    "category_name": "2. 準會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 3,
    "name": "楊祐嘉",
    "category_code": "CAT_2",
    "category_name": "2. 準會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 4,
    "name": "李嘉翔",
    "category_code": "CAT_2",
    "category_name": "2. 準會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 5,
    "name": "張沛恩",
    "category_code": "CAT_2",
    "category_name": "2. 準會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 6,
    "name": "鄭宇翔",
    "category_code": "CAT_2",
    "category_name": "2. 準會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 1,
    "name": "賴聖凱",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 2,
    "name": "林王美子",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 3,
    "name": "吳榮光",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 4,
    "name": "蔡瑞娜",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 5,
    "name": "廖振霄",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 6,
    "name": "高崑海",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 7,
    "name": "羅欣雅",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 8,
    "name": "游淑娟",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 9,
    "name": "陳詩琳",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 10,
    "name": "林恩柔",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 11,
    "name": "楊艾妮",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 12,
    "name": "范廷旭",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 13,
    "name": "黃可欣",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 14,
    "name": "辛智義",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 15,
    "name": "歐陽萱",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 16,
    "name": "李玲玲",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 17,
    "name": "蔡艾玲",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 18,
    "name": "李姿儀",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 19,
    "name": "李燦德",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 20,
    "name": "許薰心",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 21,
    "name": "郭柏凱",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 22,
    "name": "張容維",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 23,
    "name": "范芷綾",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 24,
    "name": "吳嘉慶",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 25,
    "name": "卓宜儷",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 26,
    "name": "郭馥菁",
    "category_code": "CAT_3",
    "category_name": "3. 在外教派聚會",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 1,
    "name": "王信隆",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 2,
    "name": "王常德",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 3,
    "name": "王洪仲萱",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 4,
    "name": "吳挺",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 5,
    "name": "吳敏",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 6,
    "name": "吳佳穎",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 7,
    "name": "吳震德",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 8,
    "name": "李智信",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 9,
    "name": "洪達鴻",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 10,
    "name": "趙子豪",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 11,
    "name": "陳韋廷",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 12,
    "name": "黃峻汶",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 13,
    "name": "張聖耀",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 14,
    "name": "陳茱莉",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 15,
    "name": "周繼媛",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 16,
    "name": "曾國芬",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 17,
    "name": "邱惠敏",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 18,
    "name": "邱勇德",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 19,
    "name": "陳美花",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 20,
    "name": "陳韋翰",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 21,
    "name": "廖芬梧",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 22,
    "name": "黃錦娟",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 23,
    "name": "陳博雄",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 24,
    "name": "阮國勝",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 25,
    "name": "陳麗美",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 26,
    "name": "黃昌博",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 27,
    "name": "黃美珍",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 28,
    "name": "黃信豪",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 29,
    "name": "楊之宇",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 30,
    "name": "蕭澧茂",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 31,
    "name": "蕭鈞中",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 32,
    "name": "張瑞珍",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 33,
    "name": "江淑慧",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 34,
    "name": "曾國樺",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 35,
    "name": "曾宜方",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 36,
    "name": "謝平中",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 37,
    "name": "謝蕭明佑",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 38,
    "name": "邱腓力",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 39,
    "name": "李長明",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 40,
    "name": "賴忠貫",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 41,
    "name": "曾文德",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 42,
    "name": "林玲",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 43,
    "name": "吳素玲",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 44,
    "name": "陳韋伶",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 45,
    "name": "邱湘婷",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 46,
    "name": "溫啟源",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 47,
    "name": "劉耀堂",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 48,
    "name": "夏志威",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 49,
    "name": "黃錦霞",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 50,
    "name": "黃鈺婷",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 51,
    "name": "艾麒鳳",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 52,
    "name": "江月梅",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 53,
    "name": "蔡淑芬",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 54,
    "name": "孫劭雯",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 55,
    "name": "吳惠音",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 56,
    "name": "董明芬",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 57,
    "name": "張佳琳",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 58,
    "name": "田艷芳",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 59,
    "name": "蘇政民",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 60,
    "name": "陳玉玲",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 61,
    "name": "許洋仁",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 62,
    "name": "李夢涵",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 63,
    "name": "吳景裕",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 64,
    "name": "李珮祺",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 65,
    "name": "黃德元",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 66,
    "name": "李萱",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 67,
    "name": "蘇秀霞",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 68,
    "name": "邱品諺",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 69,
    "name": "楊家昌",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 70,
    "name": "楊嬿臻",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 71,
    "name": "張志明",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 72,
    "name": "王鵬飛",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 73,
    "name": "侯柏睿",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 74,
    "name": "謝建業",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 75,
    "name": "翁明達",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 76,
    "name": "簡麗坪",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 77,
    "name": "李紫墨",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 78,
    "name": "李暐筠",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 79,
    "name": "楊神榮",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 80,
    "name": "李芳春",
    "category_code": "CAT_4",
    "category_name": "4. 外出會員(籍在人不在)",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "UNMATCHED"
  },
  {
    "seq": 1,
    "name": "李若瑜",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 2,
    "name": "李若琳",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 3,
    "name": "林信光",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 4,
    "name": "林妍恩",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 5,
    "name": "林習墨",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 6,
    "name": "林習謙",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 7,
    "name": "林約恆",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 8,
    "name": "林約葭",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 9,
    "name": "賴揚",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 10,
    "name": "賴永",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 11,
    "name": "林秝萱",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 12,
    "name": "林家畯",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 13,
    "name": "邵希祐",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 14,
    "name": "邵希美",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 15,
    "name": "陳以馨",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 16,
    "name": "黃培翔",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 17,
    "name": "黃培安",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 18,
    "name": "吳惟",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 19,
    "name": "曾定喬",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 20,
    "name": "曾定捷",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 21,
    "name": "曾沐晨",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 22,
    "name": "曾沐凡",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 23,
    "name": "潘威霖",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 24,
    "name": "潘語安",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 25,
    "name": "潘語靓",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 26,
    "name": "徐芮媞",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 27,
    "name": "徐玉靜",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 28,
    "name": "邱予恩",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 29,
    "name": "董欣宇",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 30,
    "name": "許懿恩",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 31,
    "name": "郭可人",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 32,
    "name": "郭冬煦",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 33,
    "name": "呂昶毅",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 34,
    "name": "王苡瑄",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 35,
    "name": "王苡琳",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 36,
    "name": "王苡瑈",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 37,
    "name": "王璿驊",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 38,
    "name": "王璿燁",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 39,
    "name": "鄭培璋",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 40,
    "name": "蔡孟臻",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 41,
    "name": "林沛辰",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 42,
    "name": "林禕",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 43,
    "name": "蔡昀烋",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 44,
    "name": "阮宥橙",
    "category_code": "CAT_5",
    "category_name": "5. 未陪餐會員",
    "voting_rights": false,
    "is_resident": true,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 1,
    "name": "李倚葳",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 2,
    "name": "李倚華",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 3,
    "name": "吳瑩潔",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 4,
    "name": "吳恩雅",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 5,
    "name": "吳諾亞",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 6,
    "name": "吳振謙",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 7,
    "name": "余冠賢",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 8,
    "name": "林辰諾",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 9,
    "name": "蕭潤寬",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 10,
    "name": "魏靖庭",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 11,
    "name": "蔡芯茵",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 12,
    "name": "侯掬恩",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 13,
    "name": "邱玉雯",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 14,
    "name": "邱玉慈",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 15,
    "name": "邱玉慧",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 16,
    "name": "邱玉華",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 17,
    "name": "邱玉婷",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 18,
    "name": "翁御哲",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 19,
    "name": "賀詩雁",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 20,
    "name": "鄭宇喬",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 21,
    "name": "鄭榮顯",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 22,
    "name": "黃宇哲",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 23,
    "name": "方昱蘅",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 24,
    "name": "張佳銘",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 25,
    "name": "張若漪",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 26,
    "name": "張若亞",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 27,
    "name": "張若珊",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 28,
    "name": "張巧韻",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 29,
    "name": "張品律",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 30,
    "name": "辛依潔",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 31,
    "name": "辛芮誼",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 32,
    "name": "呂昶勳",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 33,
    "name": "張妤婕",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 34,
    "name": "許珉瑋",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 35,
    "name": "許雅晶",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 36,
    "name": "陳品嘉",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 37,
    "name": "陳柏翰",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 38,
    "name": "陳麗如",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 39,
    "name": "陳俊宏",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 40,
    "name": "陳俊男",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 41,
    "name": "廖益恩",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 42,
    "name": "余大京",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 43,
    "name": "余思沐",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 44,
    "name": "余大其",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 45,
    "name": "陳猶白",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 46,
    "name": "陳璽安",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 47,
    "name": "陳璽恩",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 48,
    "name": "黃正豪",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 49,
    "name": "黃冠豪",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 50,
    "name": "段興婕",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 51,
    "name": "蘇珮緹",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 52,
    "name": "蘇恩立",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 53,
    "name": "陳祈文",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 54,
    "name": "林恩智",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 55,
    "name": "鄭恩芯",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 56,
    "name": "張瑜庭",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  },
  {
    "seq": 57,
    "name": "陳叡妍",
    "category_code": "CAT_6",
    "category_name": "6. 未陪餐籍在人不在",
    "voting_rights": false,
    "is_resident": false,
    "uid": "",
    "status": "CHILD_ONLY"
  }
];

/** 取得或初始化獨立「會員名單」工作表 */
function getOfficialMemberSheet() {
  const ss = getSS();
  let sheet = ss.getSheetByName(OFFICIAL_MEMBER_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(OFFICIAL_MEMBER_SHEET);
    sheet.appendRow(["會員姓名", "類別代碼", "類別名稱", "會友編號", "對應狀態", "具和會表決權", "居住本地", "備註"]);
  } else {
    const headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
    if (headers.length < 4 || headers[3] !== "會友編號") {
      sheet.getRange(1, 1, 1, 8).setValues([["會員姓名", "類別代碼", "類別名稱", "會友編號", "對應狀態", "具和會表決權", "居住本地", "備註"]]);
    }
  }
  return sheet;
}

/** 取得所有獨立「會員名單」資料 (API 導出用) */
function _officialMemberListNeedsSeed(data, initialList) {
  const existingNames = {};
  for (let i = 1; i < data.length; i++) {
    const name = String(data[i][0] || '').trim();
    if (name) existingNames[name] = true;
  }

  return (initialList || []).some(function(member) {
    const name = String(member && member.name || '').trim();
    return name && !existingNames[name];
  });
}

function getOfficialMembers() {
  const sheet = getOfficialMemberSheet();
  _ensureOfficialMemberActiveHeader(sheet);
  let data = sheet.getDataRange().getValues();
  
  const result = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (!row[0]) continue;
    result.push({
      rowIndex: i + 1,
      name: String(row[0]).trim(),
      categoryCode: String(row[1] || '').trim(),
      categoryName: String(row[2] || '').trim(),
      uid: String(row[3] || '').trim(),
      status: String(row[4] || '').trim(),
      votingRights: row[5] === true || String(row[5]).toUpperCase() === "TRUE",
      isResident: row[6] === true || String(row[6]).toUpperCase() === "TRUE",
      notes: String(row[7] || '').trim(),
      isActive: _isOfficialMemberActive(row[8]),
      officialMemberCode: String(row[9] || '').trim()
    });
  }
  return result;
}

/** 新增或更新獨立會員名單 */
function _nextOfficialMemberCode_(sheet, categoryCode) {
  const data = sheet.getDataRange().getValues();
  let maxSeq = 0;
  for (let i = 1; i < data.length; i++) {
    const code = String(data[i][9] || '').trim();
    const m = code.match(/-(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  const nextSeq = Math.max(maxSeq + 1, Math.max(sheet.getLastRow(), 1));
  const prefix = String(categoryCode || 'CAT_1').trim().replace(/_/g, '');
  return prefix + '-' + String(nextSeq).padStart(3, '0');
}

function _findOfficialMemberRowIndex_(sheet, officialMemberCode, name) {
  const data = sheet.getDataRange().getValues();
  const targetCode = String(officialMemberCode || '').trim();
  const targetName = String(name || '').replace(/\s+/g, '');
  if (targetCode) {
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][9] || '').trim() === targetCode) return i + 1;
    }
  }
  if (targetName) {
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').replace(/\s+/g, '') === targetName) return i + 1;
    }
  }
  return 0;
}

function saveOfficialMember(payload) {
  if (!payload || !payload.name) {
    return { success: false, message: "請提供會員姓名" };
  }

  const sheet = getOfficialMemberSheet();
  _ensureOfficialMemberActiveHeader(sheet);
  const name = String(payload.name).trim();
  const categoryCode = String(payload.categoryCode || 'CAT_1').trim();
  const categoryName = String(payload.categoryName || '1. 應到會員').trim();
  const votingRights = !!payload.votingRights;
  const isResident = !!payload.isResident;
  const notes = String(payload.notes || '').trim();
  const isActive = _isOfficialMemberActive(payload.isActive);
  const officialMemberCode = String(payload.officialMemberCode || payload.official_member_code || '').trim();
  let rowIndex = payload.rowIndex;
  if (!(rowIndex && rowIndex > 1)) {
    const matchedRow = _findOfficialMemberRowIndex_(sheet, officialMemberCode, name);
    if (matchedRow > 1) rowIndex = matchedRow;
  }

  if (rowIndex && rowIndex > 1) {
    // 編輯既有會員資料列 (保留原 UID 與鎖定狀態)
    const existingCode = String(sheet.getRange(rowIndex, 10).getValue() || '').trim();
    const codeToWrite = officialMemberCode || existingCode || _nextOfficialMemberCode_(sheet, categoryCode);
    sheet.getRange(rowIndex, 1).setValue(name);
    sheet.getRange(rowIndex, 2).setValue(categoryCode);
    sheet.getRange(rowIndex, 3).setValue(categoryName);
    sheet.getRange(rowIndex, 6).setValue(votingRights);
    sheet.getRange(rowIndex, 7).setValue(isResident);
    sheet.getRange(rowIndex, 8).setValue(notes);
    sheet.getRange(rowIndex, 9).setValue(isActive ? '啟用' : '停用');
    sheet.getRange(rowIndex, 10).setValue(codeToWrite);

    // 若名稱變更或未鎖定，重新比對
    syncOfficialMemberUIDs();
    return { success: true, message: "會員資料與類別更新成功", rowIndex: rowIndex, officialMemberCode: codeToWrite };
  } else {
    // 新增全新會員資料列 (UID 保持空白，不自動發放 LK 代碼；CATx-xxx 獨立編號)
    const codeToWrite = officialMemberCode || _nextOfficialMemberCode_(sheet, categoryCode);
    sheet.appendRow([name, categoryCode, categoryName, "", "UNMATCHED", votingRights, isResident, notes, isActive ? '啟用' : '停用', codeToWrite]);

    // 嘗試比對常態會友既有編號
    syncOfficialMemberUIDs();
    return { success: true, message: "新會員新增成功", officialMemberCode: codeToWrite };
  }
}

/**
 * 補齊 417 筆和會手冊獨立會員名單
 */
function seedOfficialMembers(initialList) {
  return { success: false, message: '預設會員補載功能已停用，請手動維護會員名單' };
  /* Legacy implementation kept below for historical reference only. */
  const sheet = getOfficialMemberSheet();
  const data = sheet.getDataRange().getValues();
  const existingOfficialNames = {};
  
  for (let i = 1; i < data.length; i++) {
    const name = String(data[i][0] || '').trim();
    if (name) existingOfficialNames[name] = true;
  }
  
  const listToUse = (initialList && initialList.length > 0) ? initialList : INITIAL_OFFICIAL_MEMBERS_GAS;
  const newRows = [];
  
  listToUse.forEach(function(m) {
    if (!existingOfficialNames[m.name]) {
      newRows.push([
        m.name,
        m.category_code || m.categoryCode,
        m.category_name || m.categoryName,
        "", // 絕不自動發放代碼，保持空白！
        "UNMATCHED",
        m.voting_rights !== undefined ? m.voting_rights : m.votingRights,
        m.is_resident !== undefined ? m.is_resident : m.isResident,
        ""
      ]);
      existingOfficialNames[m.name] = true;
    }
  });
  
  if (newRows.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, 8).setValues(newRows);
  }
  
  syncOfficialMemberUIDs();
  return { success: true, count: newRows.length };
}

/**
 * 核心：自動比對「會友名單」與獨立「會員名單」
 * 寫入與鎖定規則：
 * 1. 比對「會友名單」既有編號，若比對成功且獨立「會員名單」UID 欄位為【空白】時寫入。
 * 2. 若常態會友名單亦無編號，保持空白，絕不自動生成發放新代碼！
 * 3. 一旦已有 UID（非空白），自動【鎖定跳過】，絕不被覆寫。
 * 4. 類別 5 與 6（未陪餐）預設標記獨立狀態，不強制對應 UID。
 */
function syncOfficialMemberUIDs() {
  const ss = getSS();
  const mainSheet = getMemberSheet();
  const officialSheet = getOfficialMemberSheet();
  
  const mainData = mainSheet.getDataRange().getValues();
  const nameToUidMap = {};
  for (let i = 1; i < mainData.length; i++) {
    const name = String(mainData[i][0] || '').replace(/\s+/g, '');
    const uid = String(mainData[i][7] || '').trim(); // H 欄: 系統編號
    if (name && uid) {
      nameToUidMap[name] = uid;
    }
  }
  
  const officialData = officialSheet.getDataRange().getValues();
  let updatedCount = 0;
  let lockedCount = 0;
  let unmatchedCount = 0;
  
  for (let i = 1; i < officialData.length; i++) {
    const name = String(officialData[i][0] || '').replace(/\s+/g, '');
    const catCode = String(officialData[i][1] || '').trim();
    const currentUid = String(officialData[i][3] || '').trim(); // D 欄: 會友編號
    
    if (!name) continue;
    
    // 類別 5 (未陪餐) 與 類別 6 (未陪餐籍在人不在) 不強制對應
    if (catCode === 'CAT_5' || catCode === 'CAT_6') {
      if (!currentUid) {
        officialSheet.getRange(i + 1, 5).setValue('CHILD_ONLY');
      }
      continue;
    }
    
    // 防覆寫鎖定保護：若現有 UID 非空白，則鎖定跳過！
    if (currentUid !== '') {
      lockedCount++;
      continue;
    }
    
    // 僅在 currentUid 為空白時比對寫入既有代碼
    if (nameToUidMap[name]) {
      officialSheet.getRange(i + 1, 4).setValue(nameToUidMap[name]); // 寫入既有 UID
      officialSheet.getRange(i + 1, 5).setValue('MATCHED');          // 狀態: 已對應
      updatedCount++;
    } else {
      // 查無代碼：保持空白，絕不自動生成代碼
      officialSheet.getRange(i + 1, 5).setValue('UNMATCHED');
      unmatchedCount++;
    }
  }
  
  return {
    success: true,
    updatedCount: updatedCount,
    lockedCount: lockedCount,
    unmatchedCount: unmatchedCount
  };
}

/** 驗證會員大會 QR 點名的同步 scope，避免誤讀主日或其他會議暫存。 */
const AGM_SESSION_SHEET = 'AGM_SESSIONS';

function _normalizeAgmSessionId(sessionId) {
  const normalized = String(sessionId || '').trim().toUpperCase();
  if (!normalized || !/^[A-Z0-9_-]{6,80}$/.test(normalized)) {
    throw new Error('無效的會員大會場次');
  }
  return normalized;
}

function _getAgmSessionSheet() {
  const ss = getSS();
  let sheet = ss.getSheetByName(AGM_SESSION_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(AGM_SESSION_SHEET);
    sheet.appendRow(['SESSION_ID', 'SESSION_NAME', 'CREATED_AT', 'STATUS', 'CREATED_BY']);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(['SESSION_ID', 'SESSION_NAME', 'CREATED_AT', 'STATUS', 'CREATED_BY']);
  }
  return sheet;
}

function _isOfficialMemberActive(value) {
  if (value === false) return false;
  const normalized = String(value == null ? '' : value).trim().toLowerCase();
  return !['false', '0', 'inactive', 'disabled', '停用', '否', 'n', 'no'].includes(normalized);
}

function _ensureOfficialMemberActiveHeader(sheet) {
  const activeHeader = sheet.getRange(1, 9);
  if (!activeHeader.getValue()) activeHeader.setValue('啟用狀態');
  const codeHeader = sheet.getRange(1, 10);
  if (!codeHeader.getValue()) codeHeader.setValue('正式會員編號');
}

function _formatAgmSessionDate(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, getSS().getSpreadsheetTimeZone() || 'GMT+8', 'yyyy/MM/dd HH:mm:ss');
  }
  return String(value || '');
}

function _mapAgmSessionRow(row) {
  const sessionId = String(row[0] || '').trim().toUpperCase();
  const meetingTitle = String(row[1] || '').trim();
  if (!sessionId || !meetingTitle) return null;
  return {
    sessionId: sessionId,
    meetingTitle: meetingTitle,
    sessionName: meetingTitle,
    createdAt: _formatAgmSessionDate(row[2]),
    status: String(row[3] || 'OPEN').trim().toUpperCase() || 'OPEN',
    createdBy: String(row[4] || '').trim(),
    scope: 'AGM:' + sessionId
  };
}

function createAgmSession(meetingTitle, createdBy) {
  const title = String(meetingTitle || '').trim().replace(/\s+/g, ' ').slice(0, 100);
  if (!title) throw new Error('請先輸入場次名稱');
  const sheet = _getAgmSessionSheet();
  const now = new Date();
  const sessionId = ('S' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 7)).toUpperCase();
  sheet.appendRow([sessionId, title, now, 'OPEN', String(createdBy || '').trim()]);
  return {
    sessionId: sessionId,
    meetingTitle: title,
    sessionName: title,
    createdAt: _formatAgmSessionDate(now),
    status: 'OPEN',
    createdBy: String(createdBy || '').trim(),
    scope: 'AGM:' + sessionId
  };
}

function getAgmSessions() {
  const sheet = _getAgmSessionSheet();
  if (sheet.getLastRow() <= 1) return [];
  const rows = sheet.getDataRange().getValues();
  return rows.slice(1).map(_mapAgmSessionRow).filter(Boolean).reverse();
}

function getAgmSession(sessionId) {
  const normalized = _normalizeAgmSessionId(sessionId);
  return getAgmSessions().find(session => session.sessionId === normalized) || null;
}

function _normalizeAgmScope(scope) {
  const normalized = String(scope || '').trim();
  if (!normalized || normalized.indexOf('AGM:') !== 0 || normalized.length > 120) {
    throw new Error('無效的會員大會 QR 點名場次');
  }
  return normalized;
}

function _isValidAgmMemberKey_(value) {
  return /^(CAT\d+-\d+|LK\d+)$/i.test(String(value || '').trim());
}

function _isOfficialMemberCode_(value) {
  return /^CAT\d+-\d+$/i.test(String(value || '').trim());
}

function _getOfficialMemberLookups_() {
  const sheet = getOfficialMemberSheet();
  const data = sheet ? sheet.getDataRange().getValues() : [];
  const nameToCode = {};
  const uidToCode = {};
  const codeToUid = {};
  const codeToName = {};
  for (let i = 1; i < data.length; i++) {
    const name = String(data[i][0] || '').trim();
    const compactName = name.replace(/\s+/g, '');
    const uid = String(data[i][3] || '').trim().toUpperCase();
    const code = String(data[i][9] || '').trim().toUpperCase();
    if (code && _isOfficialMemberCode_(code)) {
      if (compactName && !nameToCode[compactName]) nameToCode[compactName] = code;
      if (uid && !uidToCode[uid]) uidToCode[uid] = code;
      if (uid && !codeToUid[code]) codeToUid[code] = uid;
      if (name && !codeToName[code]) codeToName[code] = name;
    }
  }
  return { nameToCode: nameToCode, uidToCode: uidToCode, codeToUid: codeToUid, codeToName: codeToName };
}

/** 從 SYNC_TEMP rows 取出指定會員大會 scope 的去重識別鍵（正式會員編號 CATx-xxx 或舊 LKxxxxx）。 */
function _getAgmCheckedUidsFromRows(rows, scope) {
  const keySet = {};
  (rows || []).slice(1).forEach(row => {
    if (String(row[2] || '').trim() !== scope) return;
    if (String(row[1] || '').trim().toLowerCase() !== 'checked') return;
    const key = String(row[0] || '').trim().toUpperCase();
    if (_isValidAgmMemberKey_(key)) keySet[key] = true;
  });
  return Object.keys(keySet);
}

function _getAgmLeaveUidsFromRows(rows, scope) {
  const keySet = {};
  (rows || []).slice(1).forEach(row => {
    if (String(row[2] || '').trim() !== scope) return;
    if (String(row[1] || '').trim().toLowerCase() !== 'leave') return;
    const key = String(row[0] || '').trim().toUpperCase();
    if (_isValidAgmMemberKey_(key)) keySet[key] = true;
  });
  return Object.keys(keySet);
}

function _clearAgmSyncRows(scope) {
  const normalized = _normalizeAgmScope(scope);
  const sheet = getSS().getSheetByName('SYNC_TEMP');
  if (!sheet || sheet.getLastRow() <= 1) return 0;

  const rows = sheet.getDataRange().getValues();
  let removed = 0;
  for (let i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][2] || '').trim() === normalized) {
      sheet.deleteRow(i + 1);
      removed++;
    }
  }
  return removed;
}

function _resolveAgmKeysToOfficialCodes_(keys, lookups) {
  const codeSet = {};
  const uidToCode = (lookups && lookups.uidToCode) || {};
  (keys || []).forEach(raw => {
    const k = String(raw || '').trim().toUpperCase();
    if (_isOfficialMemberCode_(k)) codeSet[k] = true;
    else if (uidToCode[k]) codeSet[uidToCode[k]] = true;
  });
  return Object.keys(codeSet);
}

/** 讀取目前會員大會 QR 掃描暫存，供所有點名裝置同步。 */
function getAgmCheckinState(scope) {
  const normalized = _normalizeAgmScope(scope);
  const sheet = getSS().getSheetByName('SYNC_TEMP');
  const rows = sheet ? sheet.getDataRange().getValues() : [];
  const lookups = _getOfficialMemberLookups_();
  const checkedSet = {};
  _getAgmCheckedUidsFromRows(rows, normalized).forEach(key => { checkedSet[key] = true; });
  const leaveKeys = _getAgmLeaveUidsFromRows(rows, normalized);
  const leaveSet = {};
  leaveKeys.forEach(key => {
    leaveSet[key] = true;
    if (lookups.uidToCode[key]) leaveSet[lookups.uidToCode[key]] = true;
  });
  if (typeof getFirebaseAttendanceTempData === 'function') {
    try {
      const firebaseData = getFirebaseAttendanceTempData(normalized);
      Object.keys(firebaseData || {}).forEach(key => {
        const mapped = lookups.uidToCode[key] || key;
        if (leaveSet[key] || leaveSet[mapped]) return;
        if (firebaseData[key].checked) checkedSet[key] = true;
        else delete checkedSet[key];
      });
    } catch (e) {
      console.log('[attendance-temp] AGM Firebase read fallback: ' + e.message);
    }
  }
  const checkedKeys = Object.keys(checkedSet);
  const checkedOfficialCodes = _resolveAgmKeysToOfficialCodes_(checkedKeys, lookups);
  const leaveOfficialCodes = _resolveAgmKeysToOfficialCodes_(leaveKeys, lookups);
  return {
    scope: normalized,
    checkedOfficialCodes: checkedOfficialCodes,
    leaveOfficialCodes: leaveOfficialCodes,
    checkedUids: checkedKeys,
    leaveUids: leaveKeys,
    count: Math.max(checkedOfficialCodes.length, checkedKeys.length)
  };
}

/** 清除指定會員大會的 QR 暫存簽到狀態。 */
function clearAgmCheckinState(scope) {
  const normalized = _normalizeAgmScope(scope);
  return { scope: normalized, removedCount: _clearAgmSyncRows(normalized) };
}

function setAgmLeaveState(nameOrUid, isOnLeave, scope, userId) {
  const normalized = _normalizeAgmScope(scope);
  const ss = getSS();
  const sheet = ss.getSheetByName('SYNC_TEMP') || ss.insertSheet('SYNC_TEMP');
  if (sheet.getLastRow() === 0) sheet.appendRow(["UID", "狀態", "類別", "時間", "操作者"]);

  const officialLookups = _getOfficialMemberLookups_();
  const memberLookups = typeof getMemberLookups === 'function' ? (getMemberLookups() || { n2u: {} }) : { n2u: {} };
  const cleaned = String(nameOrUid || '').split('(')[0].trim();
  const compact = cleaned.replace(/\s+/g, '');
  const upper = cleaned.toUpperCase();
  let key = '';
  if (_isOfficialMemberCode_(upper)) {
    key = upper;
  } else if (/^LK\d+$/i.test(upper)) {
    key = officialLookups.uidToCode[upper] || upper;
  } else {
    key = officialLookups.nameToCode[compact] || (memberLookups.n2u && memberLookups.n2u[cleaned]) || '';
  }
  if (!_isValidAgmMemberKey_(key)) throw new Error('正式會員編號或 UID 無效');

  const data = sheet.getDataRange().getValues();
  let foundRow = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0] || '').trim().toUpperCase() === key && String(data[i][2] || '').trim() === normalized) {
      foundRow = i + 1;
      break;
    }
  }

  if (isOnLeave) {
    if (foundRow !== -1) {
      sheet.getRange(foundRow, 2, 1, 4).setValues([["leave", normalized, new Date(), userId || ""]]);
    } else {
      sheet.appendRow([key, "leave", normalized, new Date(), userId || ""]);
    }
  } else if (foundRow !== -1 && String(data[foundRow - 1][1] || '').trim().toLowerCase() === 'leave') {
    sheet.deleteRow(foundRow);
  }

  return { scope: normalized, officialMemberCode: _isOfficialMemberCode_(key) ? key : '', uid: key, isOnLeave: !!isOnLeave };
}

/** 儲存會員大會 (和會) 點名紀錄至獨立工作表 '和會點名紀錄'（依正式會員編號登記） */
function saveAgmAttendance(payload) {
  if (!payload) return { success: false, message: "無點名資料" };

  const ss = getSS();
  let sheet = ss.getSheetByName('和會點名紀錄');
  if (!sheet) {
    sheet = ss.insertSheet('和會點名紀錄');
    sheet.appendRow(["點名日期", "會議名稱", "總簽到人數", "應到出席數(CAT_1)", "應到總人數(CAT_1)", "成會狀態", "出席人員明細", "操作備註"]);
  }

  const nowStr = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "GMT+8", "yyyy/MM/dd HH:mm:ss");
  const meetingTitle = String(payload.meetingTitle || "會員大會點名紀錄").trim();
  const syncScope = payload.scope ? _normalizeAgmScope(payload.scope) : '';
  const officialLookups = _getOfficialMemberLookups_();
  const providedNames = Array.isArray(payload.checkedNames)
    ? payload.checkedNames.map(name => String(name || '').trim()).filter(Boolean)
    : [];
  const rawCheckedOfficialCodes = Array.isArray(payload.checkedOfficialCodes)
    ? payload.checkedOfficialCodes.map(code => String(code || '').trim().toUpperCase()).filter(_isOfficialMemberCode_)
    : [];
  const checkedUidsInput = Array.isArray(payload.checkedUids)
    ? [...new Set(payload.checkedUids.map(uid => String(uid || '').trim().toUpperCase()).filter(uid => /^LK\d+$/i.test(uid)))]
    : [];
  const checkedOfficialCodes = [...new Set(rawCheckedOfficialCodes.concat(
    checkedUidsInput.map(uid => officialLookups.uidToCode[uid]).filter(Boolean)
  ))];
  const checkedUids = [...new Set(checkedUidsInput.concat(
    checkedOfficialCodes.map(code => officialLookups.codeToUid[code]).filter(Boolean)
  ))];
  const lookups = checkedUids.length && typeof getMemberLookups === 'function' ? (getMemberLookups() || {}) : {};
  const uidToName = lookups.u2n || {};
  const resolvedNames = providedNames.length
    ? providedNames
    : (checkedOfficialCodes.length
      ? checkedOfficialCodes.map(code => officialLookups.codeToName[code] || code)
      : checkedUids.map(uid => uidToName[uid] || uid));
  const totalPresent = Number.isFinite(Number(payload.totalPresent))
    ? Number(payload.totalPresent)
    : resolvedNames.length;
  const cat1Present = Number.isFinite(Number(payload.cat1Present)) ? Number(payload.cat1Present) : 0;
  const cat1Total = Number.isFinite(Number(payload.cat1Total)) ? Number(payload.cat1Total) : 204;
  const quorumThreshold = Number.isFinite(Number(payload.quorumThreshold))
    ? Number(payload.quorumThreshold)
    : (cat1Total > 0 ? Math.floor(cat1Total / 2) + 1 : 0);
  const isQuorumMet = quorumThreshold > 0 && cat1Present >= quorumThreshold;
  const quorumStatus = isQuorumMet ? "✅ 已達超過50%成會門檻" : "⚠️ 未達超過50%成會門檻";
  const checkedNamesStr = resolvedNames.join("、");
  const checkedOfficialCodesStr = checkedOfficialCodes.join("、");
  const checkedUidsStr = checkedUids.join("、");

  const headers = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0].map(h => String(h || '').trim());
  let uidColumnIndex = headers.indexOf('出席會員UID明細');
  if (uidColumnIndex === -1) {
    uidColumnIndex = headers.length;
    sheet.getRange(1, uidColumnIndex + 1).setValue('出席會員UID明細');
    headers.push('出席會員UID明細');
  }
  let officialCodeColumnIndex = headers.indexOf('出席正式會員編號明細');
  if (officialCodeColumnIndex === -1) {
    officialCodeColumnIndex = headers.length;
    sheet.getRange(1, officialCodeColumnIndex + 1).setValue('出席正式會員編號明細');
    headers.push('出席正式會員編號明細');
  }
  const operationColumnIndex = headers.indexOf('操作備註') !== -1 ? headers.indexOf('操作備註') : 7;
  const sessionId = payload.sessionId ? _normalizeAgmSessionId(payload.sessionId) : '';
  let nextColumnIndex = Math.max(headers.length, uidColumnIndex + 1, officialCodeColumnIndex + 1, operationColumnIndex + 1);
  let sessionColumnIndex = headers.indexOf('AGM_SESSION_ID');
  let leaveColumnIndex = headers.indexOf('LEAVE_CAT_1');
  let thresholdColumnIndex = headers.indexOf('QUORUM_THRESHOLD');
  if (sessionId && sessionColumnIndex === -1) {
    sessionColumnIndex = nextColumnIndex++;
    sheet.getRange(1, sessionColumnIndex + 1).setValue('AGM_SESSION_ID');
  }
  if (sessionId && leaveColumnIndex === -1) {
    leaveColumnIndex = nextColumnIndex++;
    sheet.getRange(1, leaveColumnIndex + 1).setValue('LEAVE_CAT_1');
  }
  if (sessionId && thresholdColumnIndex === -1) {
    thresholdColumnIndex = nextColumnIndex++;
    sheet.getRange(1, thresholdColumnIndex + 1).setValue('QUORUM_THRESHOLD');
  }
  const rowValues = [nowStr, meetingTitle, totalPresent, cat1Present, cat1Total, quorumStatus, checkedNamesStr];
  while (rowValues.length <= Math.max(uidColumnIndex, officialCodeColumnIndex, operationColumnIndex, sessionColumnIndex, leaveColumnIndex, thresholdColumnIndex)) rowValues.push('');
  rowValues[operationColumnIndex] = "系統存檔";
  rowValues[uidColumnIndex] = checkedUidsStr;
  rowValues[officialCodeColumnIndex] = checkedOfficialCodesStr;
  if (sessionColumnIndex !== -1) rowValues[sessionColumnIndex] = sessionId;
  if (leaveColumnIndex !== -1) rowValues[leaveColumnIndex] = Number(payload.cat1Leave || 0);
  if (thresholdColumnIndex !== -1) rowValues[thresholdColumnIndex] = quorumThreshold;

  sheet.appendRow(rowValues);
  if (syncScope) _clearAgmSyncRows(syncScope);

  return {
    success: true,
    message: "🎉 會員大會點名紀錄已依正式會員編號儲存至「和會點名紀錄」！",
    recordTime: nowStr,
    checkedOfficialCodes: checkedOfficialCodes,
    checkedUids: checkedUids,
    sessionId: sessionId
  };
}
