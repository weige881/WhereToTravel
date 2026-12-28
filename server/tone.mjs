/**
 * Context only for the current turn. None of these phrases is stored in a
 * profile. Factual questions, refusal and concrete trips take precedence.
 */
export function conversationCues(value) {
  const s = String(value || '')
    .trim()
    .replace(/\s+/g, '')
  const current = s.split(/(?:不过|但是|后来|还是想|可我|但我|改主意了)/).at(-1)
  const wish = current
    .replace(/想找个?人(?:听|说|陪|聊)|找个人吐槽/g, '倾诉')
    .replace(
      /(?:不想|别再|别|不要|不用|不打算|不愿|不)(?:再|帮我|给我|跟我|提|要我)?(?:出门|出去|旅行|旅游|出游|规划|推荐|行程|出行|建议|走动|走路|去哪[儿里]?|去任何地方|安排|找地方|做[个次]?决定)/g,
      ''
    )
  const outing =
    /想(?:出去|出门|走两步|走走|散步|找个?地|去|换个环境|看[看个]?水|透气)|还是去|能不能去|帮我挑|替我选|去哪[儿里]?好|去[看找逛转]|看[些点看个]?树|去看水|走两步|湖畔|出[去门][走透转逛坐看]|散散?步|河[畔边岸]|水边|树[荫下]|藏书|美术馆|图书馆|公园|胡同|地铁站|沿[着河]|看[个展]|找[个段处条一]|逛街|坐[在到]|人气|夜景|夕阳|日落|落山|晚霞|黄昏|看落日|去处|约会|推荐(?:个|一|下|几)|休息的地方|走走|透透气/.test(
      wish
    )
  const sleep =
    /(?:就|好|只|真|特别)?想(?:回[家去]|先|直接|赶紧|倒头|在家|回宿舍|再)?睡(?:觉|一觉|了|一会|会儿|个觉)|困得睁不开|只想补觉|该睡了|我[去要]睡了|让我睡一会/.test(
      s
    ) && !/不想睡|睡不着|睡够|睡醒/.test(s)
  const stop =
    /^(?:算了|算啦|不去啦|不去了|先停|先这样|不说了|到此为止)[吧哈了。！!~]*$|[，,。！!](?:那就|还是|先)?(?:算了|算啦|不去啦|不去了|先这样吧)[吧哈了先。！!~]*$|这次先不去了|别再推荐了|先到这[儿里]|谢谢.*先这样/.test(
      s
    )
  const silence =
    /^(?:现在|让我|咱们|那就|就想|我想|我先|先|就|我|能不能|只想|咱们先|还是|请){0,4}(?:安静|静静|静一静|安静待|别说话|安静待着|歇着)(?:一?[小会下儿阵]+|好吗|就行|别说话|吧|啦|么|了|哈|行吗|[。！，,？?!~…])*$/u.test(
      s
    ) ||
    /(?:什么|啥)(?:事|事情)?(?:也|都)不想(?:干|做|动)|一点(?:也|都)不想动|别(?:再)?跟我说话|先别说了|先不聊了|别给我选项|安静陪(?:着)?我|不要打扰我|什么都不想说|暂时不想说话|今天不想说话|不想说话了|别打扰我|我不想解释|别再说话|都不想动|不想坐.*(?:没|也不).{0,5}走/.test(
      s
    )
  const care =
    /陪我[坐待呆]一?会|听我说|听我讲|听我吐槽|让我吐槽|听我唠叨|先陪着我|让我说说|只听我|听我聊|有人听|先聊两句|就想.*(?:倾诉|说说)|能听听我|不想要建议|别急着给建议|不要给我计划|只想说两句|不想(?:谈|聊)(?:这个|出游|旅行)|哪[里儿]?也不想去|先不出门|先别出门|先聊一聊|就想说说|想聊一聊|想跟你说几句/.test(
      s
    )
  const workload =
    /作业|考试|期末|挂科|毕业|导师|论文|复习|还没交|答辩|考研|课设|大作业|结课|明天要交|赶报告|赶进度|ddl|deadline|PPT没/i.test(
      s
    )
  const classPressure =
    /没写完|快交了|还没动|赶不及|做不完|写不完|碎了|压得|压着|压力|批评|担心|焦虑|考砸|紧张|挂科|崩了|好难|要交|考不好|难受|太难|好烦|烦死|难过|又要|好多|顾不过来|累|好糟|不够好/.test(
      s
    )
  const upset =
    /挨骂|被骂|说了[一几两]顿|被.{0,9}(?:骂|说了|批评|训|否定)|老师批评|老板说了|受了委屈|有点委屈|心里.{0,4}堵|太难受了|吵架|闹矛盾|失恋|分手|又搞砸了|好委屈|伤心|很难过|特别想哭|想哭|哭一会|好想哭|想找个地方哭/.test(
      s
    )
  const overloaded =
    /脑[子袋].{0,5}(?:炸|嗡|乱|空白|吵|停不下)|被卷|太卷|事情堆|事压着|人要碎了|感觉要碎|电量见底|没电了|被榨干|被耗光|已经麻了|心好累|太多事|压垮|快崩了|绷不住|快没电|头都大了|停不下来/.test(
      s
    )
  const distant =
    /离.{0,6}(?:太远|有点远)|好远|这[儿里]太远|不想走那么远|别那么远|这么远|换[个一].{0,5}近|还[有能].{0,4}更近|近点的|距离太长|路上太折腾|少走点路|太远了/.test(
      s
    )
  const mixed =
    /闹中取静|人气.{0,10}(?:别太|不要太|不太|别很|别那么|没那么|不要很|不要挤|别挤|不要人挤人|但不)|有[点些人]*人声.{0,7}(?:不闹|不吵|不挤)|人多一点也没关系|有点热闹.{0,8}不挤|有人但不吵/.test(
      s
    )
  const withdrawn = stop || (sleep && !outing) || (silence && !outing) || (care && !outing)
  const needsListener =
    !outing &&
    (upset ||
      (workload &&
        classPressure &&
        /要交|没写完|赶不及|做不完|写不完|快交了|考砸|好难|哭|挂科|糟|内疚|自责|不够好|人要碎|好焦虑/.test(
          s
        )) ||
      care)
  let intro = ''
  if (upset) {
    if (/老师|导师|批评/.test(s)) intro = '被批评的那一下，确实不好受。'
    else if (/老板|主管|领导|工作/.test(s)) intro = '工作里受了委屈，先给自己留一点时间。'
    else if (/吵架|闹矛盾/.test(s)) intro = '跟在乎的人吵完架，心里可能还乱着。'
    else if (/想哭|哭一会/.test(s)) intro = '想哭也没关系，不用急着把心情整理好。'
    else intro = '听起来这件事让你挺不好受的。'
  } else if (workload && classPressure) {
    if (/作业|要交|课设/.test(s)) intro = '几件事赶在一起，光想着要交的作业就够累了。'
    else if (/答辩|报告/.test(s)) intro = '答辩的事一直挂在心上，很难一下子松下来。'
    else if (/考试|考砸|复习|挂科|期末/.test(s)) intro = '考试的压力还在，想歇一下也很自然。'
    else intro = '忙到现在，先给自己一点空当。'
  } else if (/开.{0,10}会|开会|加班/.test(s))
    intro = /开.{0,10}会|开会/.test(s) ? '会开久了，脑子还没能停下来。' : '加完班，给自己留一小段空白吧。'
  else if (/卷|紧绷|绷不住/.test(s)) intro = '一直绷着挺累的。可以先不跟谁赶进度。'
  else if (/社交|应付人|回消息/.test(s)) intro = '今天就先不用费心接别人的话了。'
  else if (/站了|腿酸|脚酸|脚累|腿累|走累了/.test(s)) intro = '腿脚辛苦了，咱们少走一点。'
  else if (overloaded) intro = '脑子里挤了太多事，先松口气吧。'
  return {
    outgoing: outing,
    stop,
    sleep,
    silence,
    care,
    workload,
    classPressure,
    upset,
    overloaded,
    withdrawn,
    needsListener,
    intro,
    distant,
    mixed
  }
}

// Do not conflate a reference to a displayed choice with a place ordinal.
export function replyIndex(text) {
  const value = text.trim().replace(/[。！!~～吧啊呀啦哈呢]+$/gu, '')
  const match = value.match(
    /^(?:选|要|我选|我想选|就选|就要|我觉得|那就|应该是|还是|就|第){0,3}([1-5一二三四五两a-eA-E])(?:种|个|项|条|那种|那个)?$/
  )
  if (/^(前者|前面那个|第一个选项|前一个)$/.test(value)) return 0
  if (/^(后者|后面那个|第二个选项|后一个)$/.test(value)) return 1
  if (!match) return -1
  const k = match[1].toUpperCase().replace('两', '二')
  return Math.max('12345'.indexOf(k), '一二三四五'.indexOf(k), 'ABCDE'.indexOf(k))
}
