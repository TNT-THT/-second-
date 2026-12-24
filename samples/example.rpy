# 示例脚本（Ren'Py 子集导入演示）
# 本文件展示本站导入器支持的 Ren'Py 常用语法：define / label / 对白 / menu / jump / return。
# Python、条件分支、图片与音频语句会被安全剥离。

define lin = Character("林澈")
define narrator = Character("旁白")

label start:
    scene bg station_rain
    narrator "雨下得正好，你站在小镇车站的屋檐下避雨。"
    lin "要进来躲雨吗？店里暖和些。"
    menu:
        "走进书店":
            jump bookstore
        "在门口等雨停":
            lin "那我陪你等。反正……我也正想看看雨。"
            jump wait_rain

label bookstore:
    narrator "门里是间旧书店，木头柜台后面坐着林澈。"
    lin "挑一本吧。雨停之前，不用还。"
    jump ending_scene

label wait_rain:
    narrator "雨丝斜织着落下来。身边忽然多了一把伞——是林澈，鞋边还沾着泥。"
    lin "一起等吧。雨停了，我送你去车站。"

label ending_scene:
    narrator "两个人站在屋檐下，雨声变得很轻。"
    lin "下次下雨，你记得来这条巷子。我也在这里。"
    return
