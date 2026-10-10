import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, type City, type Country, type Leader } from './api';

export type Locale = 'en' | 'zh-Hant';
const STORAGE_KEY = 'fourBanners.locale';

const en = {
  'brand.name': 'Four Banners',
  'brand.tagline': 'A realm of connected cities, private lands and four rival countries.',
  'alpha.badge': 'Economy alpha',
  'alpha.short': 'Lands, buildings, leaders and soldier training are live.',
  'alpha.later': 'Marching, battles, groups, AI players and season results arrive in later milestones. The full game remains the target.',
  'alpha.instant': 'Builds and training finish instantly in this alpha; queues come later.',
  'alpha.reserve': 'Trained soldiers wait in this land’s reserve. Forming armies and marching are not available yet.',
  'alpha.leaders': 'Leaders will command armies once marching and battles arrive. For now, recruit and compare them.',

  'supply.title': 'Supply another land',
  'supply.hint': 'Send resources from this land. Transfers are instant in this alpha and must fit the destination warehouse.',
  'supply.to': 'Destination',
  'supply.send': 'Send supplies',
  'supply.sent': 'Supplies delivered.',
  'err.INVALID_TRANSFER': 'Choose another owned land and whole-number supplies greater than zero.',
  'err.STORAGE_FULL': 'The destination warehouse does not have enough space.',

  'nav.world': 'World',
  'nav.lands': 'My lands',
  'nav.leaders': 'Leaders',
  'nav.barracks': 'Barracks',
  'nav.label': 'Main navigation',

  'lang.toggle': '繁體中文',
  'lang.toggleLabel': 'Switch language to Traditional Chinese',

  'res.money': 'Money',
  'res.wood': 'Wood',
  'res.iron': 'Iron',
  'res.food': 'Food',
  'res.perHour': '{value}/h',
  'res.capacity': 'Storage {value}',
  'res.playerWide': 'Player-wide, no storage cap',
  'res.landScoped': 'Stored on {city}',
  'res.noLand': 'No land selected',
  'res.land': 'Land',
  'res.updated': 'Updated {time}',
  'res.ofCapacity': '{value} / {cap}',

  'status.live': 'Synced',
  'status.offline': 'Connection lost — showing last known state, retrying',
  'status.retry': 'Retry now',
  'status.syncing': 'Syncing…',

  'auth.signIn': 'Sign in',
  'auth.register': 'Create account',
  'auth.signOut': 'Sign out',
  'auth.username': 'Username',
  'auth.password': 'Password',
  'auth.usernameHint': '3–24 letters, digits or underscores.',
  'auth.passwordHint': '10–128 characters. Never shared in links or logs.',
  'auth.usernameInvalid': 'Use 3–24 ASCII letters, digits or underscores.',
  'auth.passwordInvalid': 'Password must be 10–128 characters.',
  'auth.submitSignIn': 'Enter the realm',
  'auth.submitRegister': 'Found my house',
  'auth.working': 'Please wait…',
  'auth.guest': 'Explore the world map without an account',
  'auth.registerNote': 'New accounts join the least-populated surviving country and receive a starter land with resources in one of its cities.',
  'auth.heading': 'Raise your banner',
  'auth.whatsLive': 'Live in this alpha',
  'auth.live1': 'Explore the 200-city world map and its routes',
  'auth.live2': 'Build and upgrade on 4×4 lands; production continues offline',
  'auth.live3': 'Establish lands in friendly cities',
  'auth.live4': 'Recruit troop leaders and train 12 soldier variants',
  'auth.later': 'Coming later',
  'auth.later1': 'Marching, live battles and city capture',
  'auth.later2': 'Groups, commanders and coordinated orders',
  'auth.later3': 'AI players and season victory',
  'auth.preview': 'Current world — {cities} cities, {routes} routes',
  'auth.previewLoading': 'Loading the world map…',
  'auth.signedInAs': 'Signed in as {name}',
  'auth.guestMode': 'Exploring as guest',

  'boot.loading': 'Unrolling the atlas…',
  'boot.failed': 'The game server could not be reached.',
  'boot.retry': 'Try again',

  'world.search': 'Find a city',
  'world.searchPlaceholder': 'Search by name…',
  'world.results': '{count} cities',
  'world.noResults': 'No city matches this search.',
  'world.filter.all': 'All',
  'world.filter.friendly': 'Friendly',
  'world.filter.mine': 'My lands',
  'world.filter.prime': '300%',
  'world.zoomIn': 'Zoom in',
  'world.zoomOut': 'Zoom out',
  'world.fit': 'Fit map',
  'world.mapLabel': 'World map. Drag to pan, scroll to zoom, click a city to inspect it. A searchable city list is available beside the map.',
  'world.selectPrompt': 'Select a city on the map or from the list to see its owner, productivity bonus and routes.',
  'world.loadFailed': 'The world map could not be loaded.',
  'world.loading': 'Loading the world…',
  'world.season': 'Season',
  'world.seasonEnds': 'ends {date}',
  'world.players': '{count} players',
  'world.legend': 'Countries',
  'world.legendCities': '{count} cities',
  'world.neutral': 'Neutral',
  'world.multiplierKey': 'Productivity',
  'world.yourLand': 'Your land',
  'world.initialKey': 'Starting city',

  'city.owner': 'Owner',
  'city.productivity': 'Productivity bonus',
  'city.productivityNote': 'Public city bonus applied to land production here.',
  'city.initial': 'Starting city',
  'city.garrison': 'Neutral garrison',
  'city.garrisonValue': '{count} soldiers',
  'city.routes': 'Routes ({count})',
  'city.noRoutes': 'No routes',
  'city.yourLand': 'You have a land here.',
  'city.manage': 'Manage land',
  'city.establish': 'Establish land',
  'city.establishCost': 'Establishing costs',
  'city.establishNew': 'New lands start empty.',
  'city.reasonGuest': 'Sign in to establish lands.',
  'city.reasonForeign': 'Lands can only be established in your own country’s cities.',
  'city.reasonNeutral': 'Neutral cities must be captured first (battles arrive later).',
  'city.reasonMax': 'You already hold the maximum of {max} lands.',
  'city.reasonFunds': 'Not enough money.',
  'city.establishedOk': 'Land established in {city}.',
  'city.friendly': 'Friendly',
  'city.close': 'Clear selection',

  'lands.title': 'My lands',
  'lands.count': '{count} / {max} lands',
  'lands.pick': 'Choose land',
  'lands.empty': 'You have no lands yet.',
  'lands.emptyHint': 'Open the world map and establish a land in one of your country’s cities.',
  'lands.toWorld': 'Open world map',
  'lands.boardLabel': 'Land plots in {city}. Use arrow keys to move between plots and Enter to select.',
  'lands.plot': 'Plot {n}',
  'lands.plotPos': 'row {r}, column {c}',
  'lands.emptyPlot': 'Empty plot',
  'lands.storage': 'Storage',
  'lands.production': 'Production per hour',
  'lands.reserves': 'Soldier reserve',
  'lands.noReserves': 'No soldiers trained on this land.',
  'lands.multiplier': '{value}% productivity',
  'lands.lv': 'level {level}',

  'slot.choose': 'Choose a building for this plot',
  'slot.build': 'Build',
  'slot.upgrade': 'Upgrade to level {level}',
  'slot.level': 'Level {level} / {max}',
  'slot.maxed': 'Maximum level reached.',
  'slot.cost': 'Cost',
  'slot.missing': 'Missing {list}',
  'slot.produces': '{resource} +{rate}/h',
  'slot.producesNext': '{resource} {cur}/h → {next}/h',
  'slot.storage': '+{value} storage per level for wood, iron and food',
  'slot.storageNow': 'Adds {cur} storage → {next}',
  'slot.trains': 'Trains {unit} up to tier {tier}',
  'slot.trainsFirst': 'Unlocks {unit} tier 1',
  'slot.built': '{building} is now level {level}.',
  'slot.select': 'Select a plot on the land to build or upgrade.',

  'leaders.title': 'Troop leaders',
  'leaders.count': '{count} / {max} leaders',
  'leaders.recruit': 'Recruit a leader',
  'leaders.recruitFrom': 'Recruit from city',
  'leaders.recruitButton': 'Recruit',
  'leaders.cost': 'Recruitment cost',
  'leaders.cooldown': 'Cooldown {time}',
  'leaders.cooldownInfo': 'One recruitment every {time} per player.',
  'leaders.ready': 'Ready to recruit',
  'leaders.reasonNoLand': 'Establish a land in a friendly city first.',
  'leaders.reasonMax': 'You already lead the maximum of {max} leaders.',
  'leaders.reasonFunds': 'Not enough money.',
  'leaders.reasonCooldown': 'Recruitment is cooling down.',
  'leaders.empty': 'No leaders recruited yet.',
  'leaders.emptyHint': 'Leaders differ in rarity, starting abilities and growth. S is the rarest.',
  'leaders.level': 'Level {level}',
  'leaders.attack': 'Attack',
  'leaders.speed': 'Speed',
  'leaders.leadership': 'Leadership',
  'leaders.growth': '+{value}/lv',
  'leaders.attackMult': 'Damage ×{value}',
  'leaders.capacity': 'Commands up to {value}',
  'leaders.speedNote': 'Acts earlier in battle',
  'leaders.rarity': 'Rarity {r}',
  'leaders.new': 'New',
  'leaders.recruited': '{name} joined your house.',

  'barracks.title': 'Barracks',
  'barracks.train': 'Train',
  'barracks.count': 'Soldiers',
  'barracks.max': 'Max',
  'barracks.perSoldier': 'Per soldier',
  'barracks.total': 'Total',
  'barracks.movement': 'Movement {value}',
  'barracks.range': 'Range {value}',
  'barracks.counters': 'Strong against {unit}',
  'barracks.inReserve': '{count} in reserve',
  'barracks.locked': 'Needs {building} Lv {tier}',
  'barracks.lockedNow': 'Requires {building} level {tier} on this land (current {current}).',
  'barracks.trained': 'Trained {count} × {unit}.',
  'barracks.countInvalid': 'Enter a whole number from 1 to 1,000.',
  'barracks.reserveTitle': 'Reserve on this land',
  'barracks.selectUnit': 'Select a soldier type and tier.',

  'unit.INFANTRY': 'Infantry',
  'unit.CAVALRY': 'Cavalry',
  'unit.ARCHER': 'Archers',
  'unit.INFANTRY.1': 'Spear Levy',
  'unit.INFANTRY.2': 'Shield Guard',
  'unit.INFANTRY.3': 'Halberdier',
  'unit.INFANTRY.4': 'Iron Vanguard',
  'unit.CAVALRY.1': 'Light Rider',
  'unit.CAVALRY.2': 'Lancer',
  'unit.CAVALRY.3': 'Armoured Horse',
  'unit.CAVALRY.4': 'Cataphract',
  'unit.ARCHER.1': 'Bowman',
  'unit.ARCHER.2': 'Crossbowman',
  'unit.ARCHER.3': 'Longbow Marksman',
  'unit.ARCHER.4': 'Sharpshooter',
  'unit.tier': 'Tier {tier}',

  'building.LUMBERYARD': 'Lumberyard',
  'building.IRON_MINE': 'Iron mine',
  'building.FARM': 'Farm',
  'building.MARKET': 'Market',
  'building.WAREHOUSE': 'Warehouse',
  'building.INFANTRY_BARRACKS': 'Infantry barracks',
  'building.CAVALRY_BARRACKS': 'Cavalry stables',
  'building.ARCHERY_RANGE': 'Archery range',

  'common.loading': 'Loading…',
  'common.retry': 'Retry',
  'common.close': 'Close',
  'common.dismiss': 'Dismiss',
  'common.yes': 'Yes',
  'common.and': ', ',
  'common.unknown': 'Unknown',

  'err.generic': 'Something went wrong: {message}',
  'err.NETWORK_ERROR': 'The server could not be reached. Check your connection and try again.',
  'err.BAD_RESPONSE': 'The server returned an unreadable response.',
  'err.UNAUTHENTICATED': 'Please sign in again.',
  'err.UNAUTHORIZED': 'Please sign in again.',
  'err.FORBIDDEN': 'This action is not allowed.',
  'err.CSRF_INVALID': 'Your security token expired. It has been refreshed — please try again.',
  'err.INVALID_CSRF': 'Your security token expired. It has been refreshed — please try again.',
  'err.INVALID_CREDENTIALS': 'Username or password is incorrect.',
  'err.USERNAME_TAKEN': 'That username is already taken.',
  'err.INVALID_USERNAME': 'Use 3–24 ASCII letters, digits or underscores.',
  'err.INVALID_PASSWORD': 'Password must be 10–128 characters.',
  'err.VALIDATION_ERROR': 'Some values were not accepted. Please check and try again.',
  'err.INSUFFICIENT_FUNDS': 'Not enough money.',
  'err.INSUFFICIENT_MONEY': 'Not enough money.',
  'err.INSUFFICIENT_RESOURCES': 'Not enough resources on this land.',
  'err.LAND_LIMIT': 'You already hold the maximum number of lands.',
  'err.MAX_LANDS': 'You already hold the maximum number of lands.',
  'err.LAND_EXISTS': 'You already have a land in this city.',
  'err.LAND_ALREADY_EXISTS': 'You already have a land in this city.',
  'err.CITY_NOT_FRIENDLY': 'That city does not belong to your country.',
  'err.NOT_FRIENDLY': 'That city does not belong to your country.',
  'err.NOT_FOUND': 'That item no longer exists.',
  'err.LAND_NOT_FOUND': 'That land was not found.',
  'err.CITY_NOT_FOUND': 'That city was not found.',
  'err.INVALID_SLOT': 'That plot does not exist.',
  'err.SLOT_OCCUPIED': 'Another building already occupies that plot.',
  'err.MAX_LEVEL': 'That building is already at its maximum level.',
  'err.INVALID_BUILDING': 'Unknown building type.',
  'err.RECRUIT_COOLDOWN': 'Recruitment is still cooling down.',
  'err.COOLDOWN': 'Recruitment is still cooling down.',
  'err.LEADER_LIMIT': 'You already lead the maximum number of leaders.',
  'err.MAX_LEADERS': 'You already lead the maximum number of leaders.',
  'err.NO_LAND_IN_CITY': 'You need a land in that city first.',
  'err.BARRACKS_REQUIRED': 'This land needs the matching barracks at the required level.',
  'err.BARRACKS_LEVEL': 'This land needs the matching barracks at the required level.',
  'err.INVALID_COUNT': 'Enter a soldier count from 1 to 1,000.',
  'err.INVALID_UNIT': 'Unknown soldier type or tier.',
  'err.RATE_LIMITED': 'Too many requests. Please wait a moment.',
  'err.INTERNAL_ERROR': 'The server hit an unexpected problem. Please try again.',
  'err.MALFORMED_REQUEST': 'Some values were not accepted. Please check and try again.',
  'err.LAND_LIMIT_REACHED': 'You already hold the maximum number of lands.',
  'err.LAND_ALREADY_IN_CITY': 'You already have a land in this city.',
  'err.MAX_LEVEL_REACHED': 'That building is already at its maximum level.',
  'err.INVALID_BUILDING_TYPE': 'Unknown building type.',
  'err.LEADER_LIMIT_REACHED': 'Your recruited leaders have reached the limit.',
  'err.INVALID_UNIT_TYPE': 'Unknown soldier type.',
  'err.INVALID_TIER': 'Choose a soldier tier from 1 to 4.',
  'err.TIER_LOCKED': 'Upgrade the matching barracks to unlock this tier.',
};

export type MessageKey = keyof typeof en;

const zh: Record<MessageKey, string> = {
  'brand.name': '四旗',
  'brand.tagline': '城池相連、私有領地，四國逐鹿天下。',
  'alpha.badge': '經濟搶先版',
  'alpha.short': '領地、建築、將領與練兵已開放。',
  'alpha.later': '行軍、戰鬥、軍團、AI 玩家與賽季結算將於後續版本推出，完整遊戲仍是最終目標。',
  'alpha.instant': '本搶先版中建造與訓練即時完成，佇列功能稍後推出。',
  'alpha.reserve': '訓練完成的士兵駐留在此領地的預備隊。編組軍隊與行軍尚未開放。',
  'alpha.leaders': '行軍與戰鬥推出後，將領即可統率軍隊。目前可先招募並比較能力。',

  'supply.title': '補給其他領地',
  'supply.hint': '從此領地運送資源。本搶先版即時送達，且不得超過目的地倉儲上限。',
  'supply.to': '目的地',
  'supply.send': '運送補給',
  'supply.sent': '補給已送達。',
  'err.INVALID_TRANSFER': '請選擇其他自有領地，並輸入大於零的整數資源量。',
  'err.STORAGE_FULL': '目的地倉庫空間不足。',

  'nav.world': '天下',
  'nav.lands': '我的領地',
  'nav.leaders': '將領',
  'nav.barracks': '兵營',
  'nav.label': '主選單',

  'lang.toggle': 'English',
  'lang.toggleLabel': '切換為英文介面',

  'res.money': '金錢',
  'res.wood': '木材',
  'res.iron': '鐵礦',
  'res.food': '糧食',
  'res.perHour': '{value}/時',
  'res.capacity': '倉儲 {value}',
  'res.playerWide': '全帳號共用，無倉儲上限',
  'res.landScoped': '存放於{city}',
  'res.noLand': '未選擇領地',
  'res.land': '領地',
  'res.updated': '更新於 {time}',
  'res.ofCapacity': '{value} / {cap}',

  'status.live': '已同步',
  'status.offline': '連線中斷：顯示最後已知狀態，正在重試',
  'status.retry': '立即重試',
  'status.syncing': '同步中…',

  'auth.signIn': '登入',
  'auth.register': '建立帳號',
  'auth.signOut': '登出',
  'auth.username': '帳號名稱',
  'auth.password': '密碼',
  'auth.usernameHint': '3–24 個英文字母、數字或底線。',
  'auth.passwordHint': '10–128 個字元，不會出現在網址或紀錄中。',
  'auth.usernameInvalid': '請使用 3–24 個英文字母、數字或底線。',
  'auth.passwordInvalid': '密碼需為 10–128 個字元。',
  'auth.submitSignIn': '進入天下',
  'auth.submitRegister': '建立家門',
  'auth.working': '請稍候…',
  'auth.guest': '免登入瀏覽天下地圖',
  'auth.registerNote': '新帳號會加入人數最少且仍存續的國家，並在其城池獲得一塊附資源的起始領地。',
  'auth.heading': '豎起你的旗幟',
  'auth.whatsLive': '本搶先版已開放',
  'auth.live1': '瀏覽 200 座城池的天下地圖與路線',
  'auth.live2': '在 4×4 領地建造與升級，離線時持續生產',
  'auth.live3': '在友方城池建立領地',
  'auth.live4': '招募將領並訓練 12 種士兵',
  'auth.later': '後續推出',
  'auth.later1': '行軍、即時戰鬥與攻城',
  'auth.later2': '軍團、指揮官與協同命令',
  'auth.later3': 'AI 玩家與賽季勝負',
  'auth.preview': '目前天下：{cities} 座城池、{routes} 條路線',
  'auth.previewLoading': '正在載入天下地圖…',
  'auth.signedInAs': '目前登入：{name}',
  'auth.guestMode': '訪客瀏覽中',

  'boot.loading': '正在展開地圖…',
  'boot.failed': '無法連線至遊戲伺服器。',
  'boot.retry': '再試一次',

  'world.search': '搜尋城池',
  'world.searchPlaceholder': '輸入城池名稱…',
  'world.results': '{count} 座城池',
  'world.noResults': '找不到符合的城池。',
  'world.filter.all': '全部',
  'world.filter.friendly': '友方',
  'world.filter.mine': '我的領地',
  'world.filter.prime': '300%',
  'world.zoomIn': '放大',
  'world.zoomOut': '縮小',
  'world.fit': '顯示全圖',
  'world.mapLabel': '天下地圖。拖曳平移、滾輪縮放、點擊城池查看資訊。地圖旁另有可搜尋的城池清單。',
  'world.selectPrompt': '在地圖或清單中選擇城池，查看所屬國家、生產加成與路線。',
  'world.loadFailed': '無法載入天下地圖。',
  'world.loading': '正在載入天下…',
  'world.season': '賽季',
  'world.seasonEnds': '{date} 結束',
  'world.players': '{count} 名玩家',
  'world.legend': '國家',
  'world.legendCities': '{count} 城',
  'world.neutral': '中立',
  'world.multiplierKey': '生產加成',
  'world.yourLand': '你的領地',
  'world.initialKey': '起始城池',

  'city.owner': '所屬',
  'city.productivity': '生產加成',
  'city.productivityNote': '公開的城池加成，套用於此地領地的生產。',
  'city.initial': '起始城池',
  'city.garrison': '中立守軍',
  'city.garrisonValue': '{count} 名士兵',
  'city.routes': '路線（{count}）',
  'city.noRoutes': '沒有路線',
  'city.yourLand': '你在此城擁有領地。',
  'city.manage': '管理領地',
  'city.establish': '建立領地',
  'city.establishCost': '建立費用',
  'city.establishNew': '新領地為空地。',
  'city.reasonGuest': '登入後才能建立領地。',
  'city.reasonForeign': '只能在本國城池建立領地。',
  'city.reasonNeutral': '中立城池須先攻下（戰鬥將於後續推出）。',
  'city.reasonMax': '你已擁有上限 {max} 塊領地。',
  'city.reasonFunds': '金錢不足。',
  'city.establishedOk': '已在{city}建立領地。',
  'city.friendly': '友方',
  'city.close': '取消選擇',

  'lands.title': '我的領地',
  'lands.count': '{count} / {max} 塊領地',
  'lands.pick': '選擇領地',
  'lands.empty': '你尚未擁有領地。',
  'lands.emptyHint': '開啟天下地圖，在本國城池建立領地。',
  'lands.toWorld': '開啟天下地圖',
  'lands.boardLabel': '{city}的領地格。使用方向鍵移動，按 Enter 選取。',
  'lands.plot': '第 {n} 格',
  'lands.plotPos': '第 {r} 列第 {c} 行',
  'lands.emptyPlot': '空地',
  'lands.storage': '倉儲',
  'lands.production': '每小時產量',
  'lands.reserves': '士兵預備隊',
  'lands.noReserves': '此領地尚未訓練士兵。',
  'lands.multiplier': '生產 {value}%',
  'lands.lv': '{level} 級',

  'slot.choose': '為此格選擇建築',
  'slot.build': '建造',
  'slot.upgrade': '升級至 {level} 級',
  'slot.level': '等級 {level} / {max}',
  'slot.maxed': '已達最高等級。',
  'slot.cost': '費用',
  'slot.missing': '尚缺 {list}',
  'slot.produces': '{resource} +{rate}/時',
  'slot.producesNext': '{resource} {cur}/時 → {next}/時',
  'slot.storage': '每級為木材、鐵礦、糧食增加 {value} 倉儲',
  'slot.storageNow': '增加倉儲 {cur} → {next}',
  'slot.trains': '可訓練 {unit} 至 {tier} 階',
  'slot.trainsFirst': '解鎖 {unit} 1 階',
  'slot.built': '{building}已達 {level} 級。',
  'slot.select': '選擇領地上的一格以建造或升級。',

  'leaders.title': '將領',
  'leaders.count': '{count} / {max} 名將領',
  'leaders.recruit': '招募將領',
  'leaders.recruitFrom': '招募城池',
  'leaders.recruitButton': '招募',
  'leaders.cost': '招募費用',
  'leaders.cooldown': '冷卻 {time}',
  'leaders.cooldownInfo': '每名玩家每 {time} 可招募一次。',
  'leaders.ready': '可以招募',
  'leaders.reasonNoLand': '請先在友方城池建立領地。',
  'leaders.reasonMax': '你已擁有上限 {max} 名將領。',
  'leaders.reasonFunds': '金錢不足。',
  'leaders.reasonCooldown': '招募冷卻中。',
  'leaders.empty': '尚未招募將領。',
  'leaders.emptyHint': '將領的稀有度、初始能力與成長各不相同，S 最為稀有。',
  'leaders.level': '等級 {level}',
  'leaders.attack': '攻擊',
  'leaders.speed': '速度',
  'leaders.leadership': '統率',
  'leaders.growth': '+{value}/級',
  'leaders.attackMult': '傷害 ×{value}',
  'leaders.capacity': '可統率 {value} 人',
  'leaders.speedNote': '戰鬥中較早行動',
  'leaders.rarity': '稀有度 {r}',
  'leaders.new': '新',
  'leaders.recruited': '{name}加入了你的家門。',

  'barracks.title': '兵營',
  'barracks.train': '訓練',
  'barracks.count': '士兵數',
  'barracks.max': '最大',
  'barracks.perSoldier': '每名士兵',
  'barracks.total': '合計',
  'barracks.movement': '移動 {value}',
  'barracks.range': '射程 {value}',
  'barracks.counters': '克制{unit}',
  'barracks.inReserve': '預備 {count}',
  'barracks.locked': '需{building} {tier} 級',
  'barracks.lockedNow': '此領地需有 {tier} 級{building}（目前 {current} 級）。',
  'barracks.trained': '已訓練 {count} 名{unit}。',
  'barracks.countInvalid': '請輸入 1 至 1,000 的整數。',
  'barracks.reserveTitle': '此領地預備隊',
  'barracks.selectUnit': '請選擇兵種與階級。',

  'unit.INFANTRY': '步兵',
  'unit.CAVALRY': '騎兵',
  'unit.ARCHER': '弓兵',
  'unit.INFANTRY.1': '槍兵',
  'unit.INFANTRY.2': '盾衛',
  'unit.INFANTRY.3': '戟士',
  'unit.INFANTRY.4': '鐵衛',
  'unit.CAVALRY.1': '輕騎',
  'unit.CAVALRY.2': '槍騎',
  'unit.CAVALRY.3': '甲騎',
  'unit.CAVALRY.4': '重騎',
  'unit.ARCHER.1': '弓手',
  'unit.ARCHER.2': '弩手',
  'unit.ARCHER.3': '長弓手',
  'unit.ARCHER.4': '神射手',
  'unit.tier': '{tier} 階',

  'building.LUMBERYARD': '伐木場',
  'building.IRON_MINE': '鐵礦場',
  'building.FARM': '農田',
  'building.MARKET': '市集',
  'building.WAREHOUSE': '倉庫',
  'building.INFANTRY_BARRACKS': '步兵營',
  'building.CAVALRY_BARRACKS': '騎兵廄',
  'building.ARCHERY_RANGE': '射箭場',

  'common.loading': '載入中…',
  'common.retry': '重試',
  'common.close': '關閉',
  'common.dismiss': '關閉',
  'common.yes': '是',
  'common.and': '、',
  'common.unknown': '未知',

  'err.generic': '發生錯誤：{message}',
  'err.NETWORK_ERROR': '無法連線至伺服器，請檢查網路後再試。',
  'err.BAD_RESPONSE': '伺服器回應無法解讀。',
  'err.UNAUTHENTICATED': '請重新登入。',
  'err.UNAUTHORIZED': '請重新登入。',
  'err.FORBIDDEN': '不允許此操作。',
  'err.CSRF_INVALID': '安全憑證已過期並已更新，請再試一次。',
  'err.INVALID_CSRF': '安全憑證已過期並已更新，請再試一次。',
  'err.INVALID_CREDENTIALS': '帳號名稱或密碼錯誤。',
  'err.USERNAME_TAKEN': '此帳號名稱已被使用。',
  'err.INVALID_USERNAME': '請使用 3–24 個英文字母、數字或底線。',
  'err.INVALID_PASSWORD': '密碼需為 10–128 個字元。',
  'err.VALIDATION_ERROR': '部分資料不被接受，請檢查後再試。',
  'err.INSUFFICIENT_FUNDS': '金錢不足。',
  'err.INSUFFICIENT_MONEY': '金錢不足。',
  'err.INSUFFICIENT_RESOURCES': '此領地資源不足。',
  'err.LAND_LIMIT': '你的領地數量已達上限。',
  'err.MAX_LANDS': '你的領地數量已達上限。',
  'err.LAND_EXISTS': '你在此城已有領地。',
  'err.LAND_ALREADY_EXISTS': '你在此城已有領地。',
  'err.CITY_NOT_FRIENDLY': '此城池不屬於你的國家。',
  'err.NOT_FRIENDLY': '此城池不屬於你的國家。',
  'err.NOT_FOUND': '找不到此項目。',
  'err.LAND_NOT_FOUND': '找不到此領地。',
  'err.CITY_NOT_FOUND': '找不到此城池。',
  'err.INVALID_SLOT': '此格不存在。',
  'err.SLOT_OCCUPIED': '此格已有其他建築。',
  'err.MAX_LEVEL': '此建築已達最高等級。',
  'err.INVALID_BUILDING': '未知的建築類型。',
  'err.RECRUIT_COOLDOWN': '招募仍在冷卻中。',
  'err.COOLDOWN': '招募仍在冷卻中。',
  'err.LEADER_LIMIT': '你的將領數量已達上限。',
  'err.MAX_LEADERS': '你的將領數量已達上限。',
  'err.NO_LAND_IN_CITY': '你須先在該城擁有領地。',
  'err.BARRACKS_REQUIRED': '此領地需有對應等級的兵營。',
  'err.BARRACKS_LEVEL': '此領地需有對應等級的兵營。',
  'err.INVALID_COUNT': '請輸入 1 至 1,000 的士兵數。',
  'err.INVALID_UNIT': '未知的兵種或階級。',
  'err.RATE_LIMITED': '請求過於頻繁，請稍候。',
  'err.INTERNAL_ERROR': '伺服器發生未預期的問題，請再試一次。',
  'err.MALFORMED_REQUEST': '部分資料不被接受，請檢查後再試。',
  'err.LAND_LIMIT_REACHED': '你的領地數量已達上限。',
  'err.LAND_ALREADY_IN_CITY': '你在此城已有領地。',
  'err.MAX_LEVEL_REACHED': '此建築已達最高等級。',
  'err.INVALID_BUILDING_TYPE': '未知的建築類型。',
  'err.LEADER_LIMIT_REACHED': '你的將領數量已達上限。',
  'err.INVALID_UNIT_TYPE': '未知的兵種。',
  'err.INVALID_TIER': '請選擇第 1 至第 4 階士兵。',
  'err.TIER_LOCKED': '請升級對應兵營以解鎖此階級。',
};

const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, 'zh-Hant': zh };

type Vars = Record<string, string | number>;

export interface I18n {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: (key: MessageKey, vars?: Vars) => string;
  /** Translate a dynamic key (e.g. building type); falls back to the raw id. */
  td: (key: string, vars?: Vars) => string;
  num: (value: number, fractionDigits?: number) => string;
  rate: (value: number) => string;
  date: (iso: string) => string;
  duration: (seconds: number) => string;
  cityName: (city: Pick<City, 'name' | 'nameZh'> | undefined) => string;
  cityAltName: (city: Pick<City, 'name' | 'nameZh'> | undefined) => string;
  countryName: (country: Pick<Country, 'name' | 'nameZh'> | undefined | null) => string;
  leaderName: (leader: Pick<Leader, 'name' | 'nameZh'>) => string;
  error: (err: unknown) => string;
}

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'zh-Hant') return saved;
  } catch {
    /* storage unavailable */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'en';
  return nav.startsWith('zh') ? 'zh-Hant' : 'en';
}

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh-Hant' ? 'zh-Hant' : 'en';
    document.title = `${dictionaries[locale]['brand.name']} · ${dictionaries[locale]['alpha.badge']}`;
  }, [locale]);

  const value = useMemo<I18n>(() => {
    const dict = dictionaries[locale];
    const intlLocale = locale === 'zh-Hant' ? 'zh-Hant-TW' : 'en-US';
    const numberFormats = new Map<number, Intl.NumberFormat>();
    const fmt = (digits: number) => {
      let f = numberFormats.get(digits);
      if (!f) {
        f = new Intl.NumberFormat(intlLocale, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
        numberFormats.set(digits, f);
      }
      return f;
    };
    const dateFormat = new Intl.DateTimeFormat(intlLocale, { dateStyle: 'medium' });
    const t = (key: MessageKey, vars?: Vars) => interpolate(dict[key] ?? en[key] ?? key, vars);
    const td = (key: string, vars?: Vars) =>
      key in dict ? interpolate(dict[key as MessageKey], vars) : key.split('.').pop() ?? key;
    const zhPref = locale === 'zh-Hant';
    return {
      locale,
      setLocale,
      toggleLocale: () => setLocale(zhPref ? 'en' : 'zh-Hant'),
      t,
      td,
      num: (value, digits = 0) => fmt(digits).format(digits === 0 ? Math.floor(value) : value),
      rate: (value) => fmt(Math.abs(value) < 10 && value % 1 !== 0 ? 1 : 0).format(value),
      date: (iso) => {
        const d = new Date(iso);
        return Number.isNaN(d.getTime()) ? iso : dateFormat.format(d);
      },
      duration: (seconds) => {
        const s = Math.max(0, Math.round(seconds));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = s % 60;
        if (zhPref) {
          if (h > 0) return `${h} 小時 ${m} 分`;
          if (m > 0) return `${m} 分 ${String(sec).padStart(2, '0')} 秒`;
          return `${sec} 秒`;
        }
        if (h > 0) return `${h}h ${m}m`;
        if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`;
        return `${sec}s`;
      },
      cityName: (city) => (city ? (zhPref ? city.nameZh || city.name : city.name || city.nameZh) : '—'),
      cityAltName: (city) => (city ? (zhPref ? city.name : city.nameZh) : ''),
      countryName: (country) => (country ? (zhPref ? country.nameZh || country.name : country.name) : t('world.neutral')),
      leaderName: (leader) => (zhPref ? leader.nameZh || leader.name : leader.name || leader.nameZh),
      error: (err) => {
        if (err instanceof ApiError) {
          const key = `err.${err.code}`;
          if (key in dict) return dict[key as MessageKey];
          return t('err.generic', { message: err.message });
        }
        const message = err instanceof Error ? err.message : String(err);
        return t('err.generic', { message });
      },
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
