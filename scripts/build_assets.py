"""Generate original simple SVG fallback artwork, UI icons and basic synthesized sound effects.
Run from this directory's parent with Python 3, Pillow, cairosvg and ffmpeg installed.
Existing generated illustrations are not overwritten by this script.
"""
from pathlib import Path
import io, math, wave, subprocess
import numpy as np
from PIL import Image
import cairosvg
ROOT = Path(__file__).resolve().parents[1]
V = ROOT / 'assets/source/vectors'
C = ROOT / 'assets/cards/animals'
A = ROOT / 'assets/avatars'
U = ROOT / 'assets/ui'
L = ROOT / 'assets/logo'
S = ROOT / 'assets/audio'
for d in [V,C,A,U,L,S]: d.mkdir(parents=True,exist_ok=True)
O='#704c3e'; DARK='#49362f'; CREAM='#fff0d6'; PINK='#efa48e'; GOLD='#efb75c'; YELLOW='#f6d888'; GREEN='#93ae73'; BLUE='#8ebaca'; BROWN='#b8835e'; WHITE='#fff8e9'

def ell(x,y,rx,ry,fill,stroke=O,w=3.6,rot=0):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="{w}" transform="rotate({rot} {x} {y})"/>'
def cir(x,y,r,fill,stroke=O,w=3.6): return ell(x,y,r,r,fill,stroke,w)
def path(d,fill='none',stroke=O,w=3.6): return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def line(d,stroke=O,w=3.6): return path(d,'none',stroke,w)
def eye(x,y,r=4.5): return cir(x,y,r,DARK,'none',0)+cir(x-1.1,y-1.5,1.25,WHITE,'none',0)
def blush(x,y,rx=8,ry=4): return ell(x,y,rx,ry,PINK,'none',0)
def smile(x,y,w=13): return line(f'M{x-w/2} {y} Q{x} {y+7} {x+w/2} {y}',O,2.8)
def svg(body,view='0 0 256 256'): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" width="256" height="256">{body}</svg>'
def write_art(name, body, target, source=True):
    st=svg(body)
    if source: (V/f'{name}.svg').write_text(st,encoding='utf-8')
    png=cairosvg.svg2png(bytestring=st.encode(),output_width=512,output_height=512)
    im=Image.open(io.BytesIO(png)).convert('RGBA')
    bb=im.getchannel('A').getbbox()
    if bb:
        im=im.crop(bb); im.thumbnail((224,224),Image.Resampling.LANCZOS)
        out=Image.new('RGBA',(256,256)); out.alpha_composite(im,((256-im.width)//2,(256-im.height)//2)); im=out
    im.save(target,format='WEBP',quality=92,method=6)

# Birds. Side-facing bodies keep the characteristic beaks, feathers and legs visible.
birds={}
birds['chicken']=path('M72 173 L67 211 M67 211 l-13 5 M67 211 l12 6 M104 181 L106 217 m0 0 l-12 5 m12 -5 l12 5','none',O,5)+path('M68 132 Q25 115 38 76 Q54 93 66 88 Q83 117 97 132',BROWN)+ell(113,153,68,49,CREAM)+ell(115,149,32,22,'#e4bc88',O,3,15)+ell(160,102,37,41,WHITE)+path('M139 67 Q131 44 145 45 Q149 27 161 44 Q177 33 177 55 Q190 53 185 73','#dd7766')+path('M191 103 L216 112 L190 121 Z',GOLD)+ell(177,141,10,14,'#dd7766')+eye(174,96)+blush(179,112)
birds['duck']=path('M101 185 l-5 19 -14 8 28 2 M143 182 l4 21 -12 9 28 1','none','#c88b48',5)+path('M66 137 Q36 133 29 111 Q63 113 84 136',YELLOW)+ell(116,158,75,47,YELLOW)+ell(112,151,37,23,'#ebc16c',O,3,12)+cir(165,102,42,YELLOW)+path('M193 105 Q220 102 231 115 Q211 132 191 121',GOLD)+eye(180,94)+blush(182,114)
birds['goose']=path('M83 179 l-4 28 -13 6 27 1 M126 187 l6 21 -11 7 27 -1','none','#c48b49',5)+path('M50 153 Q27 134 31 114 L76 140',WHITE)+ell(106,163,68,43,WHITE)+path('M125 155 Q145 132 137 85 Q130 48 165 42 Q188 41 192 64 Q196 86 171 92 L170 150 Z',WHITE)+path('M182 64 Q205 60 218 72 L187 82',GOLD)+eye(174,60)+blush(179,75)+ell(96,160,35,21,CREAM,O,3,12)
birds['penguin']=ell(92,217,25,12,GOLD)+ell(162,217,25,12,GOLD)+ell(65,150,18,49,'#52606a',O,3,-28)+ell(191,150,18,49,'#52606a',O,3,28)+ell(128,134,64,85,'#46545e')+ell(128,154,48,60,WHITE,'none',0)+ell(105,99,24,29,WHITE,'none',0)+ell(151,99,24,29,WHITE,'none',0)+eye(107,94)+eye(149,94)+path('M117 107 L128 123 L139 107 Z',GOLD)+blush(94,112)+blush(162,112)
birds['parrot']=path('M94 181 L80 232 L116 211 L131 179','#6b9a86')+path('M131 188 L131 230 L153 198','#77aab5')+ell(119,144,48,60,'#df7c62',O,3,-15)+path('M87 111 Q55 144 95 184 Q137 184 149 142 Q123 124 87 111',GREEN)+path('M86 146 Q104 159 117 157 M99 167 Q121 172 134 160','none','#648351',3)+cir(150,77,42,'#e78f70')+ell(164,74,24,23,CREAM,'none',0)+path('M181 70 Q214 69 213 90 Q204 107 188 102 L195 89 L180 86 Z',GOLD)+eye(166,68)+blush(168,88)+line('M109 198 l-5 13 m5 -13 l13 10',O,4)
birds['owl']=ell(100,218,17,9,GOLD)+ell(155,218,17,9,GOLD)+path('M76 76 L64 42 L111 65 Q128 60 146 65 L192 42 L180 82 Q207 121 191 178 Q177 218 128 216 Q78 218 63 178 Q50 121 76 76',BROWN)+ell(128,161,42,48,CREAM,'none',0)+ell(73,154,16,38,'#9e6d50',O,3,14)+ell(183,154,16,38,'#9e6d50',O,3,-14)+cir(101,111,32,CREAM)+cir(155,111,32,CREAM)+cir(101,111,19,GOLD,'none',0)+cir(155,111,19,GOLD,'none',0)+eye(101,111,10)+eye(155,111,10)+path('M120 128 L128 142 L136 128 Z','#d89948')+line('M106 163 q6 9 12 0 M138 163 q6 9 12 0 M121 182 q6 9 12 0',BROWN,3)
birds['eagle']=path('M87 188 l-5 22 -18 6 m18 -6 l12 6 M134 188 l5 22 -11 7 m11 -7 l14 4','none','#b47a42',5)+path('M69 121 Q33 112 37 74 L91 115','#8f664c')+ell(116,151,65,51,'#9b6a48')+path('M60 137 Q78 117 140 129 Q134 175 79 191 Z','#b78a64')+line('M78 146 Q110 158 128 150 M75 159 Q99 172 116 167',O,3)+path('M129 114 Q114 90 126 65 Q148 39 178 56 Q194 67 191 96 L178 121 L159 113 L148 125 Z',WHITE)+path('M181 78 Q217 78 216 94 Q210 108 197 108 L199 96 L181 93',GOLD)+eye(177,75)+line('M166 65 l17 2',O,3)
birds['ostrich']=path('M93 174 L84 220 L64 228 L91 226 M128 176 L138 223 L119 230 L147 229','none','#ba8a6c',5)+path('M62 127 Q26 114 28 89 Q48 101 71 102 Z',CREAM)+ell(100,147,65,44,'#756961')+ell(90,143,38,27,'#e6ddcb')+path('M142 144 Q153 126 154 92 L157 63 Q158 41 175 39 Q188 41 185 62 L178 94 Q176 137 167 153 Z','#d9b195')+ell(178,48,23,20,'#d9b195')+path('M197 49 L220 57 L197 65 Z',GOLD)+eye(184,44)+blush(189,57)

sea={}
sea['shark']=path('M50 124 L21 85 Q52 92 72 117 L40 165 L21 181 Q27 140 50 124',BLUE)+path('M99 102 Q121 68 147 52 L150 104',BLUE)+path('M56 122 Q95 77 163 92 Q219 101 235 139 Q210 173 144 179 Q87 177 56 145 Z',BLUE)+path('M65 142 Q130 131 229 143 Q205 170 145 176 Q90 173 65 142',CREAM,'none',0)+path('M140 147 L106 200 Q153 191 170 155',BLUE)+eye(199,123,5)+path('M198 145 Q214 155 228 144 L219 158 Q205 164 198 145',WHITE)+line('M176 124 q-5 7 0 14 M166 124 q-5 7 0 14',O,2.5)
sea['dolphin']=path('M55 135 Q25 124 16 142 Q31 166 68 151 Q41 183 50 203 Q75 197 88 164',BLUE)+path('M112 94 Q117 67 140 53 L151 104',BLUE)+path('M65 142 Q89 87 149 87 Q187 86 200 112 L233 121 Q245 130 222 139 L198 143 Q175 168 139 176 Q94 179 65 142',BLUE)+path('M93 155 Q154 138 202 140 Q174 168 137 172 Q111 170 93 155',CREAM,'none',0)+path('M143 146 L112 195 Q151 189 171 155',BLUE)+eye(191,119)+line('M198 139 q14 6 24 -3',O,2.4)+blush(191,135)
sea['whale']=path('M57 140 Q26 106 14 133 Q13 159 46 169 Q19 186 40 207 Q66 190 78 167',BLUE)+ell(142,148,87,56,BLUE)+path('M66 159 Q154 142 226 155 Q208 200 145 201 Q92 198 66 159',CREAM,'none',0)+path('M133 160 Q107 194 124 212 Q151 203 166 169',BLUE)+eye(202,131,5)+smile(206,150)+blush(203,146)+line('M129 93 Q129 64 113 47 M129 93 Q143 61 159 53','#8ebaca',6)+cir(111,41,5,BLUE,'none',0)+cir(164,48,5,BLUE,'none',0)+line('M174 178 q8 15 10 17 M188 173 q7 12 10 13','#cdb99c',2)
sea['octopus']=''.join(path(d,'none','#d67e6a',20) for d in ['M77 159 Q35 163 27 139','M83 165 Q45 204 17 184','M96 171 Q70 225 48 212','M116 174 Q105 229 88 230','M140 174 Q151 229 168 230','M160 171 Q186 225 208 212','M173 165 Q211 204 239 184','M179 159 Q221 163 229 139'])+ell(128,124,68,64,'#e4937b')+eye(103,122,7)+eye(153,122,7)+blush(91,143,10,5)+blush(165,143,10,5)+smile(128,140,24)
sea['seahorse']=path('M109 91 Q91 62 116 43 Q143 25 166 54 L174 72 L202 83 L198 99 L162 103 Q175 126 165 145 Q149 175 124 180 Q97 193 108 213 Q118 229 134 214 Q142 204 132 198','none',O,31)+path('M109 91 Q91 62 116 43 Q143 25 166 54 L174 72 L202 83 L198 99 L162 103 Q175 126 165 145 Q149 175 124 180 Q97 193 108 213 Q118 229 134 214 Q142 204 132 198','none','#efb86b',24)+path('M115 105 Q87 98 73 120 Q81 143 109 147','#e5c482')+path('M120 112 Q146 127 142 150 Q135 165 118 169',CREAM,'none',0)+path('M111 48 L105 27 L124 35 L135 23 L147 39',GOLD)+eye(157,70,5)+blush(162,86)+line('M191 95 l7 -1',O,2)
sea['jellyfish']=''.join(line(d,c,7) for d,c in [('M68 130 Q45 153 69 177 Q91 194 62 222','#aa91bd'),('M98 136 Q119 158 95 183 Q81 205 105 229','#df9fb7'),('M127 137 Q107 164 136 193 Q150 214 126 232','#b59bc9'),('M157 136 Q176 161 154 186 Q142 205 167 225','#df9fb7'),('M187 131 Q211 151 188 177 Q171 201 201 216','#aa91bd')])+path('M42 125 Q46 46 128 43 Q210 46 214 125 Q204 143 188 132 Q173 148 156 134 Q140 149 128 136 Q114 148 100 134 Q83 147 68 132 Q51 142 42 125 Z','#dcb5cf')+ell(128,93,50,30,'#f1d3df','none',0)+eye(105,100)+eye(151,100)+blush(94,114)+blush(162,114)+smile(128,113)
sea['crab']=''.join(line(d,'#bd7158',9) for d in ['M74 150 L41 166 L31 183','M71 160 L43 191 L36 208','M84 171 L67 211','M182 150 L215 166 L225 183','M185 160 L213 191 L220 208','M172 171 L189 211','M78 131 L45 111 L43 83','M178 131 L211 111 L213 83'])+path('M25 75 Q9 47 31 35 L44 59 L61 42 Q82 70 59 90 Q35 105 25 75','#e48b70')+path('M231 75 Q247 47 225 35 L212 59 L195 42 Q174 70 197 90 Q221 105 231 75','#e48b70')+ell(128,155,67,43,'#e48b70')+line('M104 129 L100 107 M152 129 L156 107',O,5)+cir(100,106,12,WHITE)+cir(156,106,12,WHITE)+eye(100,106)+eye(156,106)+smile(128,151,20)+blush(101,154)+blush(155,154)
sea['seal']=path('M61 169 Q27 148 22 175 Q46 202 84 184 Q39 208 59 222 Q90 218 102 189','#a7a5ac')+ell(126,160,76,48,'#a7a5ac',O,3,-10)+ell(162,107,45,42,'#b9b8bd')+ell(179,127,27,18,CREAM,'none',0)+path('M150 168 Q128 204 159 214 Q189 186 177 165','#9999a3')+eye(151,100,5)+eye(183,103,5)+ell(178,117,8,5,DARK,'none',0)+smile(178,127)+line('M167 122 l-21 0 M168 129 l-19 7 M188 122 l21 0 M188 129 l19 7',O,2)

other={}
other['turtle']=ell(81,194,23,15,GREEN)+ell(155,195,23,15,GREEN)+path('M54 168 L27 161 L46 145',GREEN)+path('M46 163 Q46 77 122 71 Q187 71 198 162 Q143 190 46 163 Z','#83a767')+path('M65 153 Q85 88 126 86 Q167 98 180 153 Q124 181 65 153 Z','#a8b978')+line('M126 87 L107 122 L128 151 L153 122 Z M107 122 L76 119 M153 122 L176 119 M128 151 L128 170', '#587649',3)+ell(203,155,30,25,'#a9bd74')+eye(213,149)+blush(219,160)+smile(216,166,10)
other['crocodile']=path('M68 145 Q30 151 20 113 Q53 133 90 119 Q128 100 168 115 L181 111 Q199 109 235 120 L237 141 Q208 162 169 152 Q141 185 86 179 Z',GREEN)+path('M89 124 L95 103 L110 122 L122 98 L138 120 L148 104 L159 121', '#73905b')+ell(102,184,20,13,GREEN)+ell(161,183,21,12,GREEN)+ell(181,119,14,14,GREEN)+eye(184,116)+line('M187 139 L231 138',O,3)+path('M196 139 L203 149 L210 139 L217 148 L224 139',WHITE,O,2)+blush(185,140,6,4)+cir(230,125,2.5,O,'none',0)
other['snake']=path('M178 80 Q213 106 190 141 Q171 166 111 150 Q49 130 41 161 Q27 200 109 205 Q193 206 195 174 Q195 145 122 170 Q76 192 49 181','none',O,26)+path('M178 80 Q213 106 190 141 Q171 166 111 150 Q49 130 41 161 Q27 200 109 205 Q193 206 195 174 Q195 145 122 170 Q76 192 49 181','none',GREEN,20)+ell(160,76,42,31,GREEN,O,3,-6)+ell(166,87,26,15,'#d3de98','none',0)+eye(166,69)+eye(185,74)+smile(181,90)+line('M199 86 l20 3 m-6 -1 l7 -6 m-7 6 l6 6','#d97e6c',3)
other['frog']=ell(75,190,37,19,GREEN,O,3,-12)+ell(181,190,37,19,GREEN,O,3,12)+ell(128,160,59,51,GREEN)+ell(128,175,38,27,'#dce0a3','none',0)+cir(90,102,31,GREEN)+cir(166,102,31,GREEN)+ell(128,132,72,44,'#9bbd79')+cir(90,97,19,CREAM,'none',0)+cir(166,97,19,CREAM,'none',0)+eye(91,97,8)+eye(165,97,8)+blush(83,130,11,6)+blush(173,130,11,6)+smile(128,136,29)
other['chameleon']=path('M133 155 Q167 203 202 182 Q227 162 208 141 Q193 124 180 140 Q171 156 187 162','none',O,21)+path('M133 155 Q167 203 202 182 Q227 162 208 141 Q193 124 180 140 Q171 156 187 162','none','#8eb077',15)+path('M58 136 Q70 70 117 78 Q162 81 169 140 Q145 174 86 164 Z',GREEN)+path('M64 124 L44 113 L55 78 L75 48 L93 87 L119 95 L107 137 Q79 151 64 124','#9cbb80')+cir(80,102,18,'#c9d19c')+eye(76,102,8)+line('M51 121 q15 6 26 1',O,2.7)+line('M98 155 l-10 36 -20 5 M137 159 l9 33 19 4',O,10)+line('M98 155 l-10 36 -20 5 M137 159 l9 33 19 4','#a5bd7e',6)+line('M119 88 l-13 47 M139 98 l-11 39 M153 113 l-9 29','#6e935b',5)
other['butterfly']=path('M125 126 Q89 38 36 48 Q-3 60 43 127 Q3 182 58 205 Q98 215 125 153 Z','#e9a181')+path('M131 126 Q167 38 220 48 Q259 60 213 127 Q253 182 198 205 Q158 215 131 153 Z','#e9a181')+ell(72,99,24,34,GOLD,O,2,-32)+ell(184,99,24,34,GOLD,O,2,32)+cir(74,169,19,'#f8da9b')+cir(182,169,19,'#f8da9b')+ell(128,139,12,54,'#8f674c')+cir(128,84,17,BROWN)+line('M121 72 Q105 39 95 38 M135 72 Q151 39 161 38',O,3)+cir(95,38,4,BROWN)+cir(161,38,4,BROWN)+eye(122,82,3)+eye(134,82,3)+smile(128,92,8)
other['bee']=ell(105,89,29,51,'#d8e9e4',O,3,-28)+ell(151,89,29,51,'#d8e9e4',O,3,28)+ell(135,151,68,48,GOLD,O,3,9)+path('M130 105 Q151 129 148 193 L126 196 Q131 145 110 108 Z','#715448','none',0)+path('M176 116 Q192 139 187 180 L169 189 Q175 146 157 109 Z','#715448','none',0)+path('M202 151 L225 164 L202 177 Z',BROWN)+cir(83,142,36,GOLD)+line('M69 108 Q54 82 45 84 M90 108 Q102 82 111 86',O,3)+cir(45,84,5,BROWN)+cir(111,86,5,BROWN)+eye(69,138)+eye(91,138)+blush(61,151)+blush(99,151)+smile(80,151)
other['snail']=path('M30 178 Q45 156 73 156 L166 156 Q180 157 185 125 Q189 107 209 110 Q233 111 232 136 Q232 186 196 195 Q93 218 30 192 Z','#d7b18b')+cir(111,126,58,'#ba8963')+path('M151 131 Q156 96 120 88 Q88 82 75 108 Q58 145 88 162 Q120 176 137 153 Q151 134 135 116 Q114 96 102 114 Q95 127 109 137 Q121 144 126 131','none','#8e644a',5)+line('M199 113 L192 82 M219 111 L230 83',O,4)+cir(191,80,8,'#d7b18b')+cir(231,81,8,'#d7b18b')+eye(204,137)+eye(219,136)+blush(196,151,6,4)+smile(211,151,12)
for name,body in {**birds,**sea,**other}.items(): write_art(name,body,C/f'{name}.webp')

# Eight neutral, original avatar icons. Visual identity is independent of hidden card.
for i in range(8):
    shirt=['#83a68b','#e9b961','#86a9bd','#e99b80','#ad97c2','#7eb5af','#d9a36c','#a6b97a'][i]
    hair=['#6c4e3d','#a7774e','#514239','#79523d','#a36f53','#57463e','#92704f','#6e4e47'][i]
    skin=['#f2cfad','#f5d8ba','#e9bd96','#f3caa9','#d6a580','#f2d5b3','#e6b491','#f4cda8'][i]
    body=path('M49 224 Q54 174 128 168 Q202 174 207 224 Z',shirt)+ell(128,115,76,78,hair)+cir(66,122,14,skin)+cir(190,122,14,skin)+ell(128,123,61,63,skin)+path('M67 113 Q50 39 124 36 Q192 33 191 107 Q169 90 163 65 Q138 92 113 88 Q95 111 67 113',hair)
    if i in (1,5): body+=path('M48 83 Q66 27 127 28 Q190 27 209 83 L195 94 L61 94 Z',shirt)+ell(128,88,82,12,shirt)
    if i in (3,7): body+=path('M152 49 Q149 23 167 28 L181 43 L201 30 Q218 47 197 64 L181 55 L164 67 Z',PINK)
    if i in (2,6): body+=cir(103,119,22,'none',O,4)+cir(153,119,22,'none',O,4)+line('M125 119 L131 119',O,4)
    body+=eye(103,119,6)+eye(153,119,6)+blush(90,139,9,5)+blush(166,139,9,5)+smile(128,145,20)+path('M110 171 Q128 184 146 171','none',O,3)
    write_art(f'avatar-{i+1:02}',body,A/f'avatar-{i+1:02}.webp')

# Shared icons: source SVG is usable directly by the front end.
def paw(x=128,y=128,color='#f4d58e'):
    return ell(x,y+15,25,19,color,'none',0)+ell(x-27,y-10,11,14,color,'none',0,-25)+ell(x-9,y-27,11,14,color,'none',0,-10)+ell(x+12,y-27,11,14,color,'none',0,10)+ell(x+30,y-10,11,14,color,'none',0,25)
cardbase='<rect x="40" y="16" width="176" height="224" rx="18" fill="#fffcf5" stroke="#bca482" stroke-width="5"/>'
icons={
 'card-back':cardbase+'<rect x="50" y="26" width="156" height="204" rx="12" fill="#83a68b"/><rect x="59" y="35" width="138" height="186" rx="10" fill="none" stroke="#d5e1ba" stroke-width="3" stroke-dasharray="8 6"/>'+paw(),
 'identity-unknown':cardbase+path('M102 91 Q103 61 131 61 Q164 61 164 89 Q164 109 144 122 Q128 134 128 154','none','#e99b80',15)+cir(128,185,8,'#e99b80','none',0),
 'crown':path('M35 84 L84 127 L128 53 L172 127 L221 84 L198 190 L58 190 Z',GOLD,'#ac7a32',5)+path('M58 172 L198 172 L198 192 L58 192 Z','#f9d883','#ac7a32',4)+cir(35,80,9,GOLD)+cir(128,47,10,GOLD)+cir(221,80,9,GOLD)+path('M128 113 L144 134 L128 155 L112 134 Z',PINK),
 'check':cir(128,128,91,'#e5efdb','#83a68b',6)+line('M79 128 L113 161 L180 91','#547d58',14),
 'cross':cir(128,128,91,'#fbe3da','#e99b80',6)+line('M91 91 L165 165 M165 91 L91 165','#ba654e',14),
 'uncertain':cir(128,128,91,'#fff0c9','#e9b961',6)+path('M98 91 Q98 66 129 66 Q159 66 159 91 Q159 109 142 120 Q128 130 128 150','none','#a87b35',12)+cir(128,176,7,'#a87b35','none',0),
 'burst':path('M128 20 L149 81 L204 45 L185 104 L243 128 L183 148 L208 212 L150 176 L128 238 L105 176 L49 212 L72 149 L14 128 L73 105 L49 45 L108 81 Z','#f2d58a','#df906d',4),
 'app-icon':'<rect x="14" y="14" width="228" height="228" rx="54" fill="#83a68b"/>'+paw(128,145,'#ffebbe')+path('M110 58 Q110 43 128 43 Q148 43 148 59 Q148 69 137 75 Q128 81 128 93','none','#fff8e9',8)+cir(128,107,5,'#fff8e9','none',0)
}
for name,body in icons.items(): (U/f'{name}.svg').write_text(svg(body),encoding='utf-8')
png=cairosvg.svg2png(bytestring=svg(icons['app-icon']).encode(),output_width=256,output_height=256)
im=Image.open(io.BytesIO(png)); im.save(L/'icon.png'); im.save(L/'favicon.ico',sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])

# Short, original procedural sounds, not music. Low amplitude, no external libraries at runtime.
rate=22050
rng=np.random.default_rng(18)
def tone(f,d,amp=.2):
    t=np.arange(int(rate*d))/rate
    env=np.minimum(t/.008,1)*np.exp(-t/(d*.35))
    return amp*np.sin(2*np.pi*f*t)*env
sil=lambda d: np.zeros(int(rate*d))
sounds={'click':tone(610,.09), 'flip':tone(320,.10)+tone(520,.10,.08), 'turn':np.concatenate([tone(440,.12),tone(660,.16)]), 'correct':np.concatenate([tone(523,.12),tone(659,.12),tone(784,.23)]), 'wrong':np.concatenate([tone(220,.15),tone(146,.22)]), 'round-end':np.concatenate([tone(392,.13),tone(523,.13),tone(659,.17),tone(784,.25)])}
for name,y in sounds.items():
    wav=S/f'{name}.wav'
    with wave.open(str(wav),'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(rate); f.writeframes(np.clip(y*32767,-32767,32767).astype('<i2').tobytes())
    try: subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(wav),'-b:a','64k',str(S/f'{name}.mp3')],check=True); wav.unlink()
    except (OSError,subprocess.CalledProcessError): pass
print('Generated', len(birds)+len(sea)+len(other),'fallback animals, 8 avatars,',len(icons),'icons, 6 sounds.')
