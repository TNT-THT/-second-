; TyranoScript 示例（本站虚构的雨站小短篇，仅用于演示 .ks 子集导入）
; *标签 分段，[link] 组成选项，[jump] 跳转，[s] 表示停在结局。
*start
车站的雨棚下，他正收起湿伞。[p]
她站在柱子边，朝他挥了挥手。
[link target=*left]「一起等雨停。」[/link]
[link target=*right]「先去买两杯热的。」[/link]
[s]
*left
两个人并肩站在雨棚边，第一次没有把话说满。
他把伞往她那边又倾了倾。
[jump target=*ending1]
*right
他跑进雨里买回两杯热茶，回来时袖口湿了一半。
[jump target=*ending2]
*ending1
雨停时，她说：「下次下雨，我陪你一起等这场雨。」
[s]
*ending2
茶还热着，雨声却小了。她摸摸杯壁：「那，这杯算你请的。」
[s]
