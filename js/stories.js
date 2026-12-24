/*
 * Story data.
 *
 * - STORIES: original short stories written for this site. Both leads are
 *   adults (university students / graduates), first love for both
 *   (双洁设定), all-ages, no sexual content. Each story has several
 *   choice nodes; every choice is gated by the random-Luogu mechanic.
 * - EXTERNAL_CATALOG: existing free visual novels linked to their
 *   official store pages only. No text, images or music are reproduced.
 */
(function (global) {
  'use strict';

  var STORIES = [
    {
      id: 'rain-before-stop',
      title: '雨停之前',
      theme: 'rain',
      minutes: '约 8 分钟',
      tagline: '一场突如其来的雨，把两个人的伞缘，推到了同一个屋檐下。',
      cast: '林晚 × 陈屿 · 青梅竹马，都在同所大学',
      badges: ['本站原创短篇', '双洁设定 · 彼此初恋', '纯爱全年龄', '大学校园'],
      endingsTotal: 3,
      start: 's1',
      characters: {
        heroine: { name: '林晚', initial: '晚', color: '#e58bb1' },
        hero: { name: '陈屿', initial: '屿', color: '#6f9fd8' }
      },
      nodes: {
        s1: { speaker: '旁白', text: '六月的雨说下就下。图书馆门口的屋檐下挤满了人，林晚抱着三本借好的书，望着雨幕发愁——她的伞，偏偏在刚刚那阵风里翻了面。', next: 's2' },
        s2: { speaker: '林晚', text: '「陈屿？你怎么也在这里……你带伞了吗？」熟悉的声音从身后传来。陈屿把伞往她那边倾了倾：「带了。就是伞面有点小。」', next: 'before-choice-1' },
        'before-choice-1': {
          type: 'choice',
          speaker: '旁白',
          text: '雨声里，两个人之间隔着一把伞的距离。接下来，你怎么做？',
          choices: [
            { label: '「那一起走吧，我替你挡右边的雨。」', sub: '共撑一把伞', next: 'c1a', affection: 2 },
            { label: '陪她跑一趟失物招领处，借教学楼的公用伞。', sub: '先找回她的伞', next: 'c1b', affection: 1 },
            { label: '先把裙边和书护好，送她到有书架的干区躲雨。', sub: '先护住她的书', next: 'c1c', affection: 1 }
          ]
        },
        c1a: { speaker: '陈屿', text: '「你左肩都湿了。」林晚皱眉，把伞柄推回他手里一半，自己往里挪了挪。两个人肩膀轻轻挨着，谁也没先松手。', next: 'before-choice-2' },
        c1b: { speaker: '林晚', text: '失物招领处的大爷正打着盹。林晚在登记本上写下名字：「原来十年前借走我橡皮的人，也是你看的登记本啊。」她忽然笑起来。', next: 'before-choice-2' },
        c1c: { speaker: '林晚', text: '「书没湿……你的袖子湿了。」她从书里抽出一张草稿纸，笨拙地试着替他吸掉袖口的水，动作轻得像怕惊扰什么。', next: 'before-choice-2' },
        'before-choice-2': {
          type: 'choice',
          speaker: '旁白',
          text: '雨小了一些，却没有停。教学楼前积起一汪浅水，倒映着两个人的倒影。',
          choices: [
            { label: '「林晚，其实我……」把藏了很久的话说出口。', sub: '说出心意', next: 'ending-confess', affection: 2 },
            { label: '约定雨停就去西楼天台的观景台看晚霞。', sub: '留一个约定', next: 'ending-sunset', affection: 1 },
            { label: '把伞还她：「下次下雨，我陪你一起等这场雨。」', sub: '温柔收尾', next: 'ending-next-rain', affection: 1 }
          ]
        },
        'ending-confess': {
          type: 'ending',
          endingTitle: '结局 · 共伞告白',
          speaker: '林晚',
          text: '她安静地听完，睫毛上沾着细细的雨珠。半天，她把伞柄往他那边推了推：「那……这把伞，以后你替我拿着。我负责提醒你下雨。」雨声里，她的耳朵红得比晚霞还明显。'
        },
        'ending-sunset': {
          type: 'ending',
          endingTitle: '结局 · 雨后的晚霞',
          speaker: '陈屿',
          text: '雨停的时候，云层正好裂开一条缝。观景台上，林晚指着西边大片的晚霞：「你看，我就知道它不会缺席。」他望着她被霞光染红的侧脸，第一次觉得，等待也值得。'
        },
        'ending-next-rain': {
          type: 'ending',
          endingTitle: '结局 · 下一次雨',
          speaker: '旁白',
          text: '「下一次雨，」林晚把伞收进他臂弯，自己跑进斜织的雨丝里，回头挥手，「我站这里，不走。你记得，带两把伞。」'
        }
      }
    },
    {
      id: 'star-chart',
      title: '星图与晚自习',
      theme: 'stars',
      minutes: '约 8 分钟',
      tagline: '天文社招新的夜里，有人把望远镜的位置，让给了第一次抬头的人。',
      cast: '苏晴 × 陆恒 · 天文社社长与新社员',
      badges: ['本站原创短篇', '双洁设定 · 彼此初恋', '纯爱全年龄', '校园社团'],
      endingsTotal: 3,
      start: 't1',
      characters: {
        heroine: { name: '苏晴', initial: '晴', color: '#b493e6' },
        hero: { name: '陆恒', initial: '恒', color: '#5fb4a5' }
      },
      nodes: {
        t1: { speaker: '旁白', text: '天文社招新的摊位前贴着一张手绘星图。写着「猎户座腰带三星」的卡片被风吹得直响——苏晴踩上小凳去按，陆恒刚好扶住了凳脚。', next: 't2' },
        t2: { speaker: '苏晴', text: '「谢谢。……要不要来看看我们修好的望远镜？今晚天恰好放晴。」她的眼睛亮得像卡片上没干的银粉。', next: 'before-choice-1' },
        'before-choice-1': {
          type: 'choice',
          speaker: '旁白',
          text: '活动室里，赤道仪的平衡还没调好，星表摊在桌上。报名表递到了你们面前。',
          choices: [
            { label: '留下帮她一起校准望远镜，再看第一颗星。', sub: '动手帮忙', next: 'c1a', affection: 2 },
            { label: '先把今晚的星表和经纬度记清楚再说。', sub: '认真记表', next: 'c1b', affection: 1 },
            { label: '请她教自己认猎户座，顺便问她最喜欢哪颗星。', sub: '请教入门', next: 'c1c', affection: 1 }
          ]
        },
        c1a: { speaker: '苏晴', text: '「往左三格……对，就是这样。」两个人凑近目镜，第一次看见土星的环时，陆恒听见她轻轻「啊」了一声。', next: 'before-choice-2' },
        c1b: { speaker: '苏晴', text: '他把坐标一位一位抄下来，字迹工整。苏晴看了一会儿，忍不住笑：「新社员都这么认真吗？……我喜欢。」', next: 'before-choice-2' },
        c1c: { speaker: '苏晴', text: '「腰带三星在这里。」她伸手指向星图，又指向窗外同一片天空，「我的幸运星是参宿七。……你呢？」', next: 'before-choice-2' },
        'before-choice-2': {
          type: 'choice',
          speaker: '旁白',
          text: '观测结束时已近十一点。晚风有点凉，她把围巾往脖子上绕了两圈，只露出一双眼睛。',
          choices: [
            { label: '把自己多带的外套递过去：「别着凉，明天还要上课。」', sub: '体贴入微', next: 'ending-scarf', affection: 2 },
            { label: '约定下周一起查流星雨的时间，写进观测日志。', sub: '写进日志', next: 'ending-log', affection: 1 },
            { label: '「苏晴，」他说，「我明年还来天文社，可以吗？」', sub: '认真的约定', next: 'ending-next-year', affection: 1 }
          ]
        },
        'ending-scarf': {
          type: 'ending',
          endingTitle: '结局 · 借出的外套',
          speaker: '苏晴',
          text: '她裹紧外套，犹豫了一下，把一颗小小的星徽别在他书包上：「交换信物，观测员的规矩。」说完自己先笑了，耳尖却红起来。夜里的星，一颗都没有迟到。'
        },
        'ending-log': {
          type: 'ending',
          endingTitle: '结局 · 观测日志',
          speaker: '旁白',
          text: '观测日志的最后一页，多了一行新字迹：「下周，晴或流星，必赴约。」字迹是两个人的。风把星图吹得沙沙响，像在替谁应声。'
        },
        'ending-next-year': {
          type: 'ending',
          endingTitle: '结局 · 明年还来',
          speaker: '陆恒',
          text: '「明年……」苏晴望着满天星斗，忽然认真起来，「那我明年也留给天文社。好吗？」她说完，把目光落回望远镜上，手指却一直没松开日志的边角。'
        }
      }
    },
    {
      id: 'unposted-postcard',
      title: '未寄出的明信片',
      theme: 'post',
      minutes: '约 9 分钟',
      tagline: '毕业旅行的最后一程，他们在一间老邮局里，翻到了一张没有寄出的明信片。',
      cast: '沈栀 × 周亦舟 · 青梅竹马，大学毕业后重逢',
      badges: ['本站原创短篇', '双洁设定 · 彼此初恋', '纯爱全年龄', '小镇旅行'],
      endingsTotal: 3,
      start: 'p1',
      characters: {
        heroine: { name: '沈栀', initial: '栀', color: '#e5989b' },
        hero: { name: '周亦舟', initial: '舟', color: '#7aa5c4' }
      },
      nodes: {
        p1: { speaker: '旁白', text: '毕业旅行的最后一站，是沈栀外婆生活过的小镇。老邮局的木柜台后，沈栀正帮着整理几十年没寄出的明信片——其中一张，收件地址只写了一半。', next: 'p2' },
        p2: { speaker: '周亦舟', text: '「这张……」他从小册子夹层里翻出一张同款纸样，「十年前我们在小卖部买的，被我藏着一直没写完。」沈栀愣住：「你还留着？」', next: 'before-choice-1' },
        'before-choice-1': {
          type: 'choice',
          speaker: '旁白',
          text: '邮局的下午很安静，只有风扇慢慢转动。未寄出的明信片在柜台上摊开，墨迹有些褪色。',
          choices: [
            { label: '陪她按着旧地址，把小镇走一遍，找找收件人。', sub: '重走旧路', next: 'c1a', affection: 1 },
            { label: '先帮邮局把明信片按年代分类，擦去灰尘。', sub: '帮忙整理', next: 'c1b', affection: 1 },
            { label: '提议各写一张给未来的彼此，存进邮局的时光柜。', sub: '写给未来', next: 'c1c', affection: 2 }
          ]
        },
        c1a: { speaker: '沈栀', text: '旧地址是一条爬满藤蔓的小巷。巷口的老槐树还记得他们投过弹子。「原来故事没有地址，是人先走远了。」她轻声说。', next: 'before-choice-2' },
        c1b: { speaker: '周亦舟', text: '两个人把明信片一张张擦干净，排成整齐的方块。沈栀抽出一张没有署名的：「帮我留一格。……写给你的那张，我想亲自交。」', next: 'before-choice-2' },
        c1c: { speaker: '沈栀', text: '「给未来的彼此？」她咬着笔杆想了想，认真地点头，「那背面要写好日期。十年后，谁先来谁请客。」', next: 'before-choice-2' },
        'before-choice-2': {
          type: 'choice',
          speaker: '旁白',
          text: '傍晚，最后一班车还有四十分钟。邮筒在门口泛着旧旧的绿光。',
          choices: [
            { label: '在明信片背面写下十年后的约定日期，存进时光柜。', sub: '十年之约', next: 'ending-ten-years', affection: 1 },
            { label: '送她到车站门前，把攒了十年的那句话说出来。', sub: '车站告白', next: 'ending-station', affection: 2 },
            { label: '一起把写给未来的明信片投入邮筒，寄给以后的自己。', sub: '寄给未来', next: 'ending-mailbox', affection: 1 }
          ]
        },
        'ending-ten-years': {
          type: 'ending',
          endingTitle: '结局 · 十年之约',
          speaker: '旁白',
          text: '他们在明信片背面一笔一画写下日期，又并排签了名。邮局大叔笑着把卡片收进时光柜：「十年后啊——到时候，要一起回来开。」两个人对视一眼，都笑了。'
        },
        'ending-station': {
          type: 'ending',
          endingTitle: '结局 · 车站的告白',
          speaker: '沈栀',
          text: '车站广播在催促检票。她却没有立刻走，而是把那张十年前没写完的明信片塞回他手里：「我这趟回来，就是因为放不下这句话。」他的掌心微微出汗——这一次，他先开了口。'
        },
        'ending-mailbox': {
          type: 'ending',
          endingTitle: '结局 · 寄给未来',
          speaker: '沈栀',
          text: '「当——」信投进邮筒的声音轻轻的。沈栀拍拍手上的灰：「寄出去就不能反悔了。……周亦舟，未来的我们，要是过得不好，就重读一遍这张卡片。」晚风里，小镇的灯一盏盏亮起来。'
        }
      }
    }
  ];

  var EXTERNAL_CATALOG = [
    {
      id: 'rain-not-stop',
      title: '恋与未歇之雨',
      developer: 'Mirreams',
      url: 'https://store.steampowered.com/app/3757560/',
      price: '免费',
      lang: '简体中文',
      length: '7 章 · 约 7 万字 · 双结局',
      engine: "Ren'Py",
      importHint: "Ren'Py 作品：在 Steam 免费领取并安装后，打开游戏目录的 game/ 文件夹，用 unrpa 把其中的 .rpyc 解包为 .rpy 文本，再在本页「导入端口」多选导入——章节脚本可一次选择多个文件，导入后每个选项自动上锁。",
      badges: ['免费', '视觉小说', '双结局', '简体中文'],
      desc: '失去部分记忆的男主阳，遇见自称是他青梅竹马兼女友的少女小雨。两人重访曾经制造共同回忆的地点，一起寻回记忆，也还原失忆的真相。'
    },
    {
      id: 'rains-love-memory',
      title: "雨的恋记 (Rain's love memory)",
      developer: 'Yuying Zzz',
      url: 'https://store.steampowered.com/app/1058000/Rains_love_memory/',
      price: '免费',
      lang: '简体中文（仅中文）',
      length: '短篇 · 约 1–2 小时 · 多结局',
      engine: "Ren'Py",
      importHint: "Ren'Py 作品：在 Steam 免费领取并安装后，打开游戏目录的 game/ 文件夹，用 unrpa 把其中的 .rpyc 解包为 .rpy 文本，再在本页「导入端口」多选导入——章节脚本可一次选择多个文件，导入后每个选项自动上锁。",
      badges: ['免费', '视觉小说', '国产个人作品'],
      desc: '雨天里，主角遇见一位被淋湿、自称只在雨天出现的少女「雨」。随着不断相处，两人的距离逐渐缩短，结局由你的选择决定。'
    },
    {
      id: 'izumi',
      title: '鹤乡恋旅',
      developer: '中央创游 NCUGameCreator / 鹤乡恋旅制作团队',
      url: 'https://store.steampowered.com/app/1189850/',
      price: '免费',
      lang: '繁体中文',
      length: '多路线 · 自由安排行程',
      engine: "引擎未公开",
      importHint: "导入支持：若原作为 Ren'Py（.rpy）或 TyranoScript（.ks），可提取文本脚本后在本页「导入端口」导入；其他引擎可用 GARbro 等工具导出纯文本后按通用 TXT 导入。原版请通过官方页游玩。",
      badges: ['免费', '视觉小说', '多路线', '繁体中文'],
      desc: '一位对未来感到迷茫的大学毕业生，决定前往旅游资源丰富的出水进行自我探索之旅，在旅途中遇见性格各异的角色，寻找浪漫与方向。'
    },
    {
      id: 'autumn-romance',
      title: '秋恋物语 Autumn Romance',
      developer: '异度沸腾动漫社-沸腾工作室',
      url: 'https://store.steampowered.com/app/1874810/',
      price: '免费',
      lang: '简体中文',
      length: '多分支 · 多结局 · 长篇',
      engine: "引擎未公开",
      importHint: "导入支持：若原作为 Ren'Py（.rpy）或 TyranoScript（.ks），可提取文本脚本后在本页「导入端口」导入；其他引擎可用 GARbro 等工具导出纯文本后按通用 TXT 导入。原版请通过官方页游玩。",
      badges: ['免费', '视觉小说', '多结局', '简体中文'],
      desc: '一个总是一个人的普通大学生，在夏末推开宿舍的门、走进人群之后，平静的生活开始泛起波澜。这是一个青涩懵懂、关于陪伴与成长的秋天故事。'
    },
    {
      id: 'our-life',
      title: 'Our Life: Beginnings & Always',
      developer: 'GB Patch Games',
      url: 'https://store.steampowered.com/app/1129190/Our_Life_Beginnings_Always/',
      price: '免费本体（可选 DLC 收费）',
      lang: 'English（无简体中文）',
      length: '约 16–24 小时 · 四个人生阶段',
      engine: "Ren'Py",
      importHint: "Ren'Py 作品：从 Steam 安装免费本体后，游戏目录 game/（及 DLC 脚本）中的 .rpyc 可用 unrpa 解包为 .rpy，再在「导入端口」多选导入（可一次选择多个脚本文件），选项自动上锁。",
      badges: ['Free to Play', '视觉小说', '可自定义', '英文'],
      desc: '一款治愈向视觉小说：塑造自己的角色，从童年到成年，与隔壁的男孩 Cove 一起长大。关系类型与细节均可高度自定义，也可以只是最温暖的邻里陪伴。'
    }
  ];

  global.STORIES = STORIES;
  global.EXTERNAL_CATALOG = EXTERNAL_CATALOG;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { STORIES: STORIES, EXTERNAL_CATALOG: EXTERNAL_CATALOG };
  }
})(typeof window !== 'undefined' ? window : globalThis);
