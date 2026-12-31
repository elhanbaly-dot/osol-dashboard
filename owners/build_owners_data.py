#!/usr/bin/env python3
"""Sync owners aggregates from Claude sheet (read-only) to owners/data.json.
Private sheet cannot be read by public GitHub Pages at open (401), so this
publishes aggregates only; page fetches data.json no-store on every open.
Duplicate collector tabs are never read here: source is Claude totals sheet.
"""
import subprocess,json,pathlib
CLI='/opt/hatch/bin/hatch_gws_cli'; SID='1ba41UE4kpyV9QH2J12ZRJi02vkxe_prloss2L3wEMmE'
def get(r):
 o=subprocess.run([CLI,'sheets','spreadsheets','values','get','--params',json.dumps({'spreadsheetId':SID,'range':r})],capture_output=True,text=True,timeout=120)
 return json.loads(o.stdout).get('values',[])
def n(v): return int(round(float(str(v).replace(',','').replace('%','') or 0)))
tot=get('الإجماليات!A1:G9'); mon=get('التحصيل الشهري!A1:J16'); upd=get('التحديث!A1:B2')
rows={}
for r in tot[1:]: rows[r[1]]={'total':n(r[2]),'collected':n(r[3]),'remaining':n(r[4]),'pct':float(r[5].replace('%',''))}
cur=rows['طلاب العام الحالي 1448']; grad=rows['خريجو العام الماضي 1447']
grad.update({'paid':169,'students':194})
months=[]
for r in mon[1:6]:
 r=r+['']*10; months.append({'name':r[0],'collected':n(r[3]),'prev':n(r[4]) if r[4] else None,'estimated':n(r[8])})
data={'updatedAt':upd[0][1],'dataUntil':upd[1][1],'current':cur,
 'branches':[{'name':k,**rows[k]} for k in ['القويعية','المزاحمية']],
 'stages':[{'name':k,**rows[k]} for k in ['الروضة','الابتدائي','المتوسط','الثانوي']],
 'graduates':grad,
 'top':{'total':cur['total']+grad['total'],'collected':cur['collected']+grad['collected'],'remaining':cur['remaining']+grad['remaining']},
 'months':months,'ytd':sum(m['collected'] for m in months)}
checks={
 'branches_total_diff':sum(x['total'] for x in data['branches'])-cur['total'],
 'branches_collected_diff':sum(x['collected'] for x in data['branches'])-cur['collected'],
 'stages_total_diff':sum(x['total'] for x in data['stages'])-cur['total'],
 'stages_collected_diff':sum(x['collected'] for x in data['stages'])-cur['collected'],
 'months_diff':data['ytd']-n(next(r[3] for r in mon if r and r[0]=='مجموع الشهور'))}
data['checks']=checks
assert abs(checks['branches_total_diff'])<=1 and checks['branches_collected_diff']==0
assert abs(checks['stages_total_diff'])<=1 and checks['stages_collected_diff']==0
assert checks['months_diff']==0
p=pathlib.Path(__file__).parent/'data.json';p.write_text(json.dumps(data,ensure_ascii=False,indent=1))
print(json.dumps(data,ensure_ascii=False,indent=1))
