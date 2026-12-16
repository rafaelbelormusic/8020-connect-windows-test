#ifndef CONNECT_CONTROL_PROTOCOL_H
#define CONNECT_CONTROL_PROTOCOL_H
#include <ctype.h>
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

typedef enum { CONNECT_HEARTBEAT, CONNECT_STOP, CONNECT_POINTER, CONNECT_KEY, CONNECT_WHEEL } ConnectKind;
typedef struct { ConnectKind kind; double x,y,dx,dy; int button,down; char action[8],code[24]; } ConnectInput;
static const char *connect_ws(const char *p){while(*p==' '||*p=='\t'||*p=='\r'||*p=='\n')p++;return p;}
static int connect_string(const char **cursor,char *out,size_t capacity){
 const char *p=*cursor;if(*p++!='"')return 0;size_t n=0;
 while(*p && *p!='"'){unsigned char c=(unsigned char)*p++;if(c<32 || c>126 || c=='\\' || n+1>=capacity)return 0;out[n++]=(char)c;}
 if(*p++!='"')return 0;out[n]=0;*cursor=p;return 1;
}
static int connect_number(const char **cursor,double *out){
 const char *start=*cursor,*p=start;if(*p=='-')p++;
 if(*p=='0')p++;else{if(*p<'1'||*p>'9')return 0;while(isdigit((unsigned char)*p))p++;}
 if(*p=='.'){p++;if(!isdigit((unsigned char)*p))return 0;while(isdigit((unsigned char)*p))p++;}
 if(*p=='e'||*p=='E'){p++;if(*p=='+'||*p=='-')p++;if(!isdigit((unsigned char)*p))return 0;while(isdigit((unsigned char)*p))p++;}
 if(p-start>64)return 0;char buffer[65];memcpy(buffer,start,(size_t)(p-start));buffer[p-start]=0;*out=strtod(buffer,NULL);if(!isfinite(*out))return 0;*cursor=p;return 1;
}
static int connect_parse(const char *json,ConnectInput *out){
 if(!json || strlen(json)>512)return 0;memset(out,0,sizeof(*out));const char *p=connect_ws(json);if(*p++!='{')return 0;
 unsigned mask=0;char kind[16]={0};
 for(;;){p=connect_ws(p);char field[16];if(!connect_string(&p,field,sizeof(field)))return 0;p=connect_ws(p);if(*p++!=':')return 0;p=connect_ws(p);unsigned bit=0;double n=0;
  if(!strcmp(field,"kind")){bit=1;if(!connect_string(&p,kind,sizeof(kind)))return 0;}
  else if(!strcmp(field,"x")){bit=2;if(!connect_number(&p,&out->x))return 0;}
  else if(!strcmp(field,"y")){bit=4;if(!connect_number(&p,&out->y))return 0;}
  else if(!strcmp(field,"action")){bit=8;if(!connect_string(&p,out->action,sizeof(out->action)))return 0;}
  else if(!strcmp(field,"button")){bit=16;if(!connect_number(&p,&n)||n!=floor(n)||n<0||n>2)return 0;out->button=(int)n;}
  else if(!strcmp(field,"code")){bit=32;if(!connect_string(&p,out->code,sizeof(out->code)))return 0;}
  else if(!strcmp(field,"down")){bit=64;if(!strncmp(p,"true",4)){out->down=1;p+=4;}else if(!strncmp(p,"false",5)){out->down=0;p+=5;}else return 0;}
  else if(!strcmp(field,"dx")){bit=128;if(!connect_number(&p,&out->dx))return 0;}
  else if(!strcmp(field,"dy")){bit=256;if(!connect_number(&p,&out->dy))return 0;}
  else return 0;
  if(mask&bit)return 0;mask|=bit;p=connect_ws(p);if(*p=='}'){p++;break;}if(*p++!=',')return 0;
 }
 if(*connect_ws(p))return 0;
 if(!strcmp(kind,"heartbeat")&&mask==1){out->kind=CONNECT_HEARTBEAT;return 1;}
 if(!strcmp(kind,"stop")&&mask==1){out->kind=CONNECT_STOP;return 1;}
 if(!strcmp(kind,"pointer")&&mask==31&&out->x>=0&&out->x<=1&&out->y>=0&&out->y<=1&&(!strcmp(out->action,"move")||!strcmp(out->action,"down")||!strcmp(out->action,"up"))){out->kind=CONNECT_POINTER;return 1;}
 if(!strcmp(kind,"key")&&mask==97&&out->code[0]){out->kind=CONNECT_KEY;return 1;}
 if(!strcmp(kind,"wheel")&&mask==385&&fabs(out->dx)<=100&&fabs(out->dy)<=100){out->kind=CONNECT_WHEEL;return 1;}
 return 0;
}
// Physical desktop coordinates, including displays left/above the primary one.
static int connect_absolute(double normalized,double origin,double size,int desktopOrigin,int desktopSize,long *result){
 if(!isfinite(normalized)||!isfinite(origin)||!isfinite(size)||normalized<0||normalized>1||size<1||desktopSize<2)return 0;
 double pixel=origin+normalized*(size-1);if(pixel<desktopOrigin||pixel>desktopOrigin+desktopSize-1)return 0;
 *result=(long)llround((pixel-desktopOrigin)*65535.0/(desktopSize-1));return 1;
}
#endif
