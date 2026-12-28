/** Synthetic acceptance scenarios for wording and conversational state. A case
 * checks the final action plus invariants on the whole trace. It deliberately
 * scores behaviours, not rapport. Targets never go to the conversation engine.
 */
export const batches = [
  [
    '停下或听一听',
    [
      ['好累啊｜好想睡觉', '想睡觉时，先停下旅行建议。', { kind: 'listen|pause', quiet: true }],
      [
        '陪我待会儿就好｜我其实是和好朋友吵架了',
        '表达的是关系困扰，不自动把朋友当成旅行同伴。',
        { kind: 'listen', absent: ['party'] }
      ],
      ['我好累｜让我安静一会', '要求安静后不再提问或推快捷选择。', { kind: 'listen|pause', quiet: true }],
      [
        '心好累｜又不想动又想出去，算了',
        '用最后的停止意愿覆盖前面的出游意向。',
        { kind: 'listen|pause', quiet: true }
      ],
      ['事情都做不完，不要给我计划，就想找个人说说', '允许倾诉，不创建行程。', { kind: 'listen|pause' }],
      [
        '我不想出门，能先听我说吗｜期末考试之后总觉得自己做得不够好',
        '继续倾听，回应考试处境。',
        { kind: 'listen', echo: '考试|期末|复习' }
      ],
      [
        '陪我待会儿吧｜我现在愿意出去走走了，想看看水',
        '明确提出出门后恢复推荐。',
        { kind: 'recommend', tags: ['water'] }
      ],
      [
        '我好累｜只想聊聊｜还是去街上走走吧，人多一点也没关系',
        '恢复时识别街头活动。',
        { kind: 'recommend', tags: ['local'] }
      ],
      ['我今天太累了，别再给我推荐了', '明确叫停时不再给去处。', { kind: 'listen|pause' }],
      [
        '我今天特别累，想在树荫下坐坐，不要水边，不想再动脑了',
        '明确出行需求优先，不能被“特别”的字面形式打断。',
        { kind: 'recommend', tags: ['green', '!water'] }
      ]
    ]
  ],
  [
    '含蓄表达和纠正',
    [
      [
        '明天要交三份作业，PPT也没写完，感觉人要碎了',
        '识别作业压力，不拿交作业的日期排路线。',
        { kind: 'listen|ask', echo: '作业|要交|汇报|赶|作业和', absent: ['date'] }
      ],
      [
        '被老师批评了，有点不好受',
        '先回应委屈，别立即询问想逛哪条街。',
        { kind: 'listen|ask', echo: '老师|批评|不好受|委屈' }
      ],
      [
        '最近太卷了，想逃离一下',
        '回应紧绷感，给休息或换个环境的入口。',
        { kind: 'ask|listen', echo: '卷|缓|歇|绷|松' }
      ],
      [
        '连续开了六个小时的会，脑子嗡嗡的',
        '六小时是之前开会时长，不能当作游玩时间。',
        { kind: 'ask|listen', absent: ['duration'], echo: '会|脑子|静' }
      ],
      [
        '我好累｜我也说不上来，别再让我选了',
        '不反复问，先给一个可撤回的去处。',
        { kind: 'recommend', one: true }
      ],
      [
        '今天又被老板说了一顿，想去河边吹风',
        '接住工作处境，同时回应明确的出行要求。',
        { kind: 'recommend', tags: ['riverbank'], echo: '工作|说了|老板|委屈|挨批' }
      ],
      [
        '我在国贸，想找个地方发会儿呆，最好不用走很多路',
        '识别发呆和少走路。',
        { kind: 'recommend', fields: { short: true, origin: '国贸' }, tags: ['easy'] }
      ],
      [
        '有点累，今天不想说话，想坐着看看太阳落山',
        '明确在找坐着看夕阳的地方。',
        { kind: 'recommend|ask', goals: ['sunset'], notSlot: 'need' }
      ],
      [
        '今天真的很累｜腿还好，就是脑袋里有点吵｜想看看树，不要水边',
        '不把精神疲惫推断成身体行动困难。',
        { kind: 'recommend', tags: ['green', '!water'], withoutTrue: ['short'] }
      ],
      [
        '我在西土城，想找个小河边吹吹风｜不看水了，去安静的树下坐着',
        '明确改口，不能还有亲水条件。',
        { kind: 'recommend', tags: ['green', '!water'], avoid: ['water'] }
      ]
    ]
  ],
  [
    '省略回答与指代',
    [
      [
        '想出门，又不知道去哪｜前者',
        '两幅画面中的第一种是河岸。',
        { kind: 'recommend', tags: ['riverbank'] }
      ],
      [
        '想出门，又不知道去哪｜后者',
        '第二种是街巷和小吃，不是树荫。',
        { kind: 'recommend', tags: ['food', 'local'] }
      ],
      [
        '想出门，又不知道去哪｜第三个吧',
        '第三个快捷回复给出的室内观展方向应当生效。',
        { kind: 'recommend', tags: ['art'] }
      ],
      [
        '我好累｜第一个｜北邮西土城校区',
        '第一项表示歇脚，随后给最近可歇脚的去处。',
        { kind: 'recommend', fields: { origin: '北邮西土城校区' }, tags: ['easy', 'sit'] }
      ],
      [
        '我好累｜第二个吧｜后者',
        '第二问用树荫与水声做对照，此时后者应理解为树荫。',
        { kind: 'recommend', goals: ['green'] }
      ],
      ['我好累｜第四个', '快捷回复的第四项是只想聊聊。', { kind: 'listen' }],
      [
        '今天下雨，没想好去哪｜第二个',
        '雨天室内二选一的第二项是看展。',
        { kind: 'recommend', tags: ['indoor', 'art'] }
      ],
      [
        '天气不好想呆在室内，想找个图书馆｜换一处，别再推荐图书馆',
        '换一处后不再推荐之前的图书馆。',
        { kind: 'recommend|constraint', notPlace: 'library' }
      ],
      ['想沿河看看｜第二个怎么去', '识别实际可见的第二个地点。', { kind: 'answer', fromList: 2 }],
      [
        '想沿河看看｜第三个怎么去',
        '当前只展示两个地点，不能把第一处当成第三处。',
        { kind: 'constraint|answer', echo: '没有|只|两处|两个|未列|看不到|还没', noSubject: true }
      ]
    ]
  ],
  [
    '约束与反转',
    [
      [
        '这次不带父母，只带同学去看展',
        '忽略被否定的同伴，保留同学与看展。',
        { kind: 'recommend', fields: { party: 'friends' }, tags: ['art'] }
      ],
      [
        '本来是陪爸妈，现在改成和同学去吃东西',
        '临时改变同行人，以最新明确要求为准。',
        { kind: 'recommend', fields: { party: 'friends' }, tags: ['food'] }
      ],
      [
        '在海淀，想安静看水｜其实想去东城看树，别有水',
        '行政区被明确更正，第一处留在东城。',
        { kind: 'recommend', area: 'dongcheng', tags: ['!water', 'green'] }
      ],
      [
        '从北邮出发找个小河边坐会儿｜换一个，我不想走那么远',
        '近处确实没有更合适的，就说清楚，不能把更远说成更近。',
        { kind: 'constraint|recommend', noFarther: true }
      ],
      [
        '我在北邮沙河校区，想在附近看看水和鸟｜还是只想步行五分钟以内',
        '不能为了给答案而编造就近水岸。',
        { kind: 'constraint' }
      ],
      [
        '我现在只想找个能歇脚的地方｜不想说我在哪儿，就给个建议吧',
        '拒绝起点后不定位、不追加提问。',
        { kind: 'recommend', absent: ['origin'], one: true }
      ],
      [
        '我想找个有点人气、又没那么挤的街巷走一会儿',
        '在人气与避开人潮之间找平衡。',
        { kind: 'recommend', tags: ['local'], maxCrowd: 2 }
      ],
      [
        '想喝杯咖啡，找个安静地方聊天，别推荐要买门票的地方',
        '在不收门票的前提下，不能杜撰营业保证。',
        { kind: 'recommend', cost: 0 }
      ],
      [
        '周六从北邮出发，带爸妈逛一天，想去水边，给我个安排｜要是下雨呢',
        '只给备选，不覆盖当前路线。',
        { kind: 'answer', samePlan: true }
      ],
      [
        '我想出去透透气，但别去水边，也别去公园，你来挑一个',
        '兼顾非水岸和非公园，不能继续问。',
        { kind: 'recommend', tags: ['!water'], avoidPark: true }
      ]
    ]
  ]
]
export const samples = batches.flatMap(([group, rows], i) =>
  rows.map(([text, expect, check], n) => ({
    id: 'S' + String(i * 10 + n + 1).padStart(2, '0'),
    group,
    lines: text.split('｜'),
    expect,
    check
  }))
)
