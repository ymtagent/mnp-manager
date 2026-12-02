/* MNP管理 — 内蔵の初期データ（匿名化済み）
 * 直近1案件・9回線＋ネット＋でんき。氏名・電話番号・MNP予約番号・店舗名・住所・メールは含みません。
 * 回線は「回線1」〜「回線9」のみ。金額は元データと1円単位で一致します。
 * このファイルはアプリ本体の一部で、端末内の localStorage には触れません。
 */
window.MNP_BUILTIN_DATA = {
 "id": "builtin1-v1",
 "label": "内蔵の初期データ（直近1案件）",
 "note": "実在の氏名・電話番号・MNP予約番号・店舗名・住所・メールを含みません。金額は元データと1円単位で一致します。",
 "months": 7,
 "cases": [
  {
   "id": "builtin1-1",
   "name": "ワイモバイル → UQモバイル（最新）",
   "months": 7,
   "createdAt": 1796194800000,
   "updatedAt": 1796194800000,
   "fromCarrier": "ワイモバイル",
   "toCarrier": "UQモバイル",
   "shop": "",
   "contractDate": "",
   "status": "検討中",
   "cbDue": "",
   "cbReceived": false,
   "lines": [
    {
     "carrier": "UQモバイル",
     "planBase": 3180,
     "deviceMonthly": 245,
     "fee": 4500,
     "deviceFirst": 1790,
     "firstMonth": 690,
     "otherInit": 700,
     "otherMonthly": 195,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -500
      },
      {
       "name": "値引き②光セット",
       "amount": -1000
      }
     ],
     "options": [],
     "contractor": "回線1",
     "model": "15→17e",
     "yahoo": "あり"
    },
    {
     "carrier": "UQモバイル",
     "planBase": 3980,
     "deviceMonthly": 245,
     "fee": 4500,
     "deviceFirst": 1790,
     "firstMonth": 742,
     "otherInit": 705,
     "otherMonthly": 315,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -500
      },
      {
       "name": "値引き②光セット",
       "amount": -600
      }
     ],
     "options": [],
     "contractor": "回線2",
     "model": "15→17e",
     "yahoo": "あり"
    },
    {
     "carrier": "UQモバイル",
     "planBase": 3180,
     "deviceMonthly": 0,
     "fee": 4500,
     "deviceFirst": 0,
     "firstMonth": 638,
     "otherInit": 516,
     "otherMonthly": 150,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -700
      },
      {
       "name": "値引き②光セット",
       "amount": -1000
      }
     ],
     "options": [],
     "contractor": "回線3",
     "model": "8",
     "yahoo": "あり"
    },
    {
     "carrier": "UQモバイル",
     "planBase": 3180,
     "deviceMonthly": 0,
     "fee": 4500,
     "deviceFirst": 0,
     "firstMonth": 638,
     "otherInit": 516,
     "otherMonthly": 150,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -700
      },
      {
       "name": "値引き②光セット",
       "amount": -1000
      }
     ],
     "options": [],
     "contractor": "回線4",
     "model": "SE",
     "yahoo": "あり"
    },
    {
     "carrier": "UQモバイル",
     "planBase": 3180,
     "deviceMonthly": 0,
     "fee": 4500,
     "deviceFirst": 0,
     "firstMonth": 638,
     "otherInit": 516,
     "otherMonthly": 150,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -700
      },
      {
       "name": "値引き②光セット",
       "amount": -1000
      }
     ],
     "options": [],
     "contractor": "回線5",
     "model": "7Plusピンク",
     "yahoo": "あり"
    },
    {
     "carrier": "UQモバイル",
     "planBase": 3180,
     "deviceMonthly": 0,
     "fee": 4500,
     "deviceFirst": 0,
     "firstMonth": 638,
     "otherInit": 516,
     "otherMonthly": 150,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -700
      },
      {
       "name": "値引き②光セット",
       "amount": -1000
      }
     ],
     "options": [],
     "contractor": "回線6",
     "model": "12ProMax Blue",
     "yahoo": "あり"
    },
    {
     "carrier": "UQモバイル",
     "planBase": 3180,
     "deviceMonthly": 0,
     "fee": 4500,
     "deviceFirst": 0,
     "firstMonth": 638,
     "otherInit": 516,
     "otherMonthly": 150,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -700
      },
      {
       "name": "値引き②光セット",
       "amount": -1000
      }
     ],
     "options": [],
     "contractor": "回線7",
     "model": "12ProMax gold",
     "yahoo": "あり"
    },
    {
     "carrier": "UQモバイル",
     "planBase": 3180,
     "deviceMonthly": 0,
     "fee": 4500,
     "deviceFirst": 0,
     "firstMonth": 638,
     "otherInit": 516,
     "otherMonthly": 150,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -700
      },
      {
       "name": "値引き②光セット",
       "amount": -1000
      }
     ],
     "options": [],
     "contractor": "回線8",
     "model": "7Plusブルー",
     "yahoo": "なし"
    },
    {
     "carrier": "UQモバイル",
     "planBase": 3180,
     "deviceMonthly": 0,
     "fee": 4500,
     "deviceFirst": 0,
     "firstMonth": 638,
     "otherInit": 516,
     "otherMonthly": 150,
     "cb": 44444,
     "discounts": [
      {
       "name": "値引き①増量op",
       "amount": -700
      },
      {
       "name": "値引き②光セット",
       "amount": -1000
      }
     ],
     "options": [],
     "contractor": "回線9",
     "model": "Android",
     "yahoo": "あり"
    }
   ],
   "net": {
    "carrier": "UQモバイル",
    "planBase": 6272,
    "deviceMonthly": 0,
    "fee": 0,
    "deviceFirst": 0,
    "firstMonth": 0,
    "otherInit": 0,
    "otherMonthly": 0,
    "cb": 0,
    "discounts": [],
    "options": []
   },
   "denki": {
    "carrier": "UQモバイル",
    "planBase": 0,
    "deviceMonthly": 0,
    "fee": 0,
    "deviceFirst": 0,
    "firstMonth": 0,
    "otherInit": 0,
    "otherMonthly": 0,
    "cb": 0,
    "discounts": [],
    "options": []
   }
  }
 ]
};
