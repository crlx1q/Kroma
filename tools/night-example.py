"""Reproduce the original, editable Northline component example, with no network."""
import json
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'examples'
out.mkdir(exist_ok=True)
layers=[]
def shape(kind,name,x,y,w,h,parent=1,**extra):
    i=len(layers)+1
    layers.append(dict(id=i,parent=parent,kind=kind,name=name,x=x,y=y,w=w,h=h,**extra)); return i
def rect(name,x,y,w,h,color,**extra):return shape('rect',name,x,y,w,h,fill=color,**extra)
def label(name,txt,x,y,w,h,size,fill,weight=600,**extra):return shape('text',name,x,y,w,h,text=txt,size=size,fill=fill,weight=weight,wrap=False,**extra)
def sign(x,y,color,title,sub):
    first=not any(n.get('symbolMaster') for n in layers)
    src={} if first else {'symbolOf':next(n['id'] for n in layers if n.get('symbolMaster'))}
    if first:src={'symbolMaster':True}
    shape('star','Северная звезда · '+title,x,y,45,45,sides=4,ratio=36,angle=12,fill=color,**src)
    label('Станция '+title,title,x-2,y+66,240,40,28,'#EEEEDF',630)
    label('Подпись '+title,sub,x,y+114,250,28,12,'#B2B7AF',550)
frame=shape('frame','Northline · Атлас',0,0,920,520,parent=0,fill='#192522',clip=True,radius=12)
label('Серия','NORTHLINE     /     SYSTEMS',34,26,400,26,14,'#D4EE8C',700,tracking=1.6)
label('Номер','АТЛАС СИМВОЛОВ     01 / 02',585,26,300,26,12,'#B2B7AF',600,align='right')
rect('Верхняя отсечка',34,64,852,1,'#4E5A51')
label('Заголовок','Северная линия',31,83,850,87,66,'#F1F2E8',680,tracking=-2)
label('Дескриптор','Один знак, три станции. Измени цвет оригинала, и маршрут изменится целиком.',36,189,840,27,16,'#BBC7B5',470)
for k,(x,y,t,sub) in enumerate([(55,259,'Пристань','N01    /    ОРИГИНАЛ'),(345,259,'Перевал','N02    /    ЭКЗЕМПЛЯР'),(637,259,'Маяк','N03    /    ЭКЗЕМПЛЯР')]):
    rect('Панель '+t,x-20,233,268,187,'#293730',radius=8)
    sign(x,y,'#D4EE8C',t,sub)
rect('Нижняя отсечка',34,449,852,1,'#4E5A51')
label('Низ','ПОЛЕВАЯ КОЛЛЕКЦИЯ    /    KROMA',35,468,650,25,12,'#AAB6A8',600,tracking=1)
label('Печать','64.44° N',707,467,175,27,16,'#D4EE8C',650,align='right')
p1=layers
layers=[];frame=shape('frame','Northline · Билет',0,0,720,320,parent=0,fill='#E9EDDB',clip=True,radius=12)
label('Этикетка','NORTHLINE®    /    PASSENGER COPY',23,21,650,24,13,'#375744',720,tracking=1.3)
rect('Линия',23,54,672,1,'#ADB9A1')
label('Номер рейса','N° 047',18,79,530,107,80,'#1C3025',680,tracking=-3)
shape('star','Самостоятельный знак билета',591,84,77,77,sides=4,ratio=36,angle=12,fill='#3D6B41',symbolMaster=True)
label('Маршрут','ПРИСТАНЬ  →  МАЯК',26,199,620,40,27,'#375744',640)
rect('Отсечка',23,259,672,1,'#ADB9A1')
label('Примечание','ДЕМОНСТРАЦИОННЫЙ МАКЕТ     ·     НЕ ПРОЕЗДНОЙ ДОКУМЕНТ',25,276,665,22,11,'#375744',600,tracking=0.6)
doc={'format':'Kroma','version':1,'assets':{},'doc':{'version':1,'active':0,'name':'Северная линия · Northline','pages':[{'name':'Атлас знака','color':'#DCE0D8','nodes':p1},{'name':'Пассажирский билет','color':'#CBD3C4','nodes':layers}]}}
(out/'Northline.kroma').write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':'))+'\n')
