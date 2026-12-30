# อาคารรู้ได้อย่างไรว่าเราอยู่ตรงไหน

สื่อการสอนเรื่อง Indoor Positioning (ระบบระบุตำแหน่งในอาคาร) ลากคนในแผนผัง แล้วดูว่าแต่ละวิธีคำนวณตำแหน่งอย่างไรและพลาดแค่ไหน

![UWB วัดระยะจากเสาสี่ต้น วงกลมตัดกันที่ตำแหน่งคน](docs/uwb.png)

## เริ่มใช้

ดับเบิลคลิก `index.html` ไม่ต้องติดตั้งอะไรและไม่ต้องมีเน็ต

นำขึ้น Vercel หรือ GitHub Pages ได้เลย ไม่มีขั้นตอน build

## มีอะไรบ้าง

| หัวข้อ | สิ่งที่เห็น |
|---|---|
| 1. ทำไมไม่ใช้ GPS | คำตอบกระจายจนไม่รู้ว่าอยู่ห้องไหน |
| 2. เทียบแผนที่สัญญาณ | จุดที่คล้ายที่สุด 3 จุด และผลเมื่อย้ายตู้เหล็กโดยไม่ทำแผนที่ใหม่ |
| 3. อยู่ใกล้จุดไหน | Beacon ที่แรงที่สุด และตำแหน่งที่ทำให้ตอบผิดห้อง |
| 4. จับเวลาเดินทาง | ToF เป็นวงกลม TDoA เป็นเส้นไฮเพอร์โบลา |
| 5. วัดมุมที่สัญญาณมา | เทียบตัวรับ 1 ตัวกับ 2 ตัว |
| 6. เลือกใช้อะไรดี | กราฟเทียบทุกวิธีในแผนผังเดียวกัน และตารางพร้อมที่มา |

- **ย้ายคน:** ลาก แตะจุดอื่นในแผนผัง หรือใช้ปุ่มลูกศร
- **สอนหน้าห้อง:** กด "เล่นอัตโนมัติ" คนจะเดินผ่านทุกห้อง และเปลี่ยนหัวข้อทุก 14 วินาที
- **เปิดตรงหัวข้อ:** ต่อท้าย URL ด้วย `#gps` `#fingerprint` `#proximity` `#uwb` `#aoa` หรือ `#compare`

## แบบจำลองคิดอย่างไร

ทุกวิธีเห็นเฉพาะค่าที่วัดได้ซึ่งมีสัญญาณรบกวน ไม่ได้แอบดูตำแหน่งจริง ค่าที่ตั้งไว้ในระดับ "ปานกลาง":

| ค่า | ตั้งไว้ |
|---|---|
| ความแรงสัญญาณ | ลดตามระยะแบบลอการิทึม (ตัวคูณ 2.2) ผ่านผนังลดอีก 4 dB ตู้เหล็ก 14 dB |
| ความคลาดเคลื่อน RSSI | 4 dB |
| ความคลาดเคลื่อนระยะ UWB | 10 ซม. |
| ความคลาดเคลื่อนมุม | 5 องศา |
| ความคลาดเคลื่อน GPS ในอาคาร | 12 ม. ต่อแกน |

ตัวเลขนี้เลือกมาเพื่อการสอน อาคารจริงให้ผลต่างกันได้มาก แก้ได้ที่ต้นไฟล์ [`js/sim.js`](js/sim.js)

ยังไม่ได้จำลอง: สัญญาณสะท้อน, ความคลาดเคลื่อนของ UWB เมื่อผ่านผนัง, นาฬิกาของเสาที่ไม่ตรงกัน และความสูง

## โครงสร้าง

```text
index.html       โครงหน้าเว็บ
css/style.css    หน้าตา
js/sim.js        อาคาร สัญญาณ และการคำนวณตำแหน่ง
js/lessons.js    ข้อความและที่มา แก้เนื้อหาที่นี่
js/map.js        วาดแผนผังและรับการลาก
js/app.js        ปุ่ม ผลลัพธ์ และการเล่นอัตโนมัติ
test/            ชุดทดสอบ
```

รันชุดทดสอบด้วย `node --test` (Node.js 22 ขึ้นไป)

## ที่มา

- [GPS Accuracy](https://archive.gps.gov/systems/gps/performance/accuracy/), GPS.gov
- [RADAR: An In-Building RF-based User Location and Tracking System](https://www.microsoft.com/en-us/research/?p=151369), Bahl และ Padmanabhan, 2000
- [Dead on Arrival: An Empirical Study of The Bluetooth 5.1 Positioning System](https://arxiv.org/abs/1909.08063), Cominelli และคณะ, 2019
- [เอกสารที่ระบุความแม่นยำของชิป DW3000](https://par.nsf.gov/servlets/purl/10343337), NSF Public Access Repository
- [What is the read range for a typical RFID tag?](https://support.gs1.org/support/solutions/articles/43000734166-what-is-the-read-range-for-a-typical-rfid-tag), GS1
- [Wi-Fi RTT](https://source.android.com/docs/core/connect/wifi-rtt), Android Open Source Project

ฟอนต์ Prompt ใช้ตามสัญญา SIL Open Font License ดู [`fonts/LICENSE.txt`](fonts/LICENSE.txt)
