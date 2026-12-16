#define WIN32_LEAN_AND_MEAN
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#endif
#include <windows.h>
#include <stdio.h>
#include "control-protocol.h"

typedef struct {const char *name;WORD scan;int extended;} Key;
static const Key keys[]={
 {"KeyA",0x1e,0},{"KeyB",0x30,0},{"KeyC",0x2e,0},{"KeyD",0x20,0},{"KeyE",0x12,0},{"KeyF",0x21,0},{"KeyG",0x22,0},{"KeyH",0x23,0},{"KeyI",0x17,0},{"KeyJ",0x24,0},{"KeyK",0x25,0},{"KeyL",0x26,0},{"KeyM",0x32,0},{"KeyN",0x31,0},{"KeyO",0x18,0},{"KeyP",0x19,0},{"KeyQ",0x10,0},{"KeyR",0x13,0},{"KeyS",0x1f,0},{"KeyT",0x14,0},{"KeyU",0x16,0},{"KeyV",0x2f,0},{"KeyW",0x11,0},{"KeyX",0x2d,0},{"KeyY",0x15,0},{"KeyZ",0x2c,0},
 {"Digit0",0x0b,0},{"Digit1",0x02,0},{"Digit2",0x03,0},{"Digit3",0x04,0},{"Digit4",0x05,0},{"Digit5",0x06,0},{"Digit6",0x07,0},{"Digit7",0x08,0},{"Digit8",0x09,0},{"Digit9",0x0a,0},
 {"Space",0x39,0},{"Enter",0x1c,0},{"Tab",0x0f,0},{"Backspace",0x0e,0},{"Delete",0x53,1},{"Escape",0x01,0},{"ArrowLeft",0x4b,1},{"ArrowRight",0x4d,1},{"ArrowUp",0x48,1},{"ArrowDown",0x50,1},{"Home",0x47,1},{"End",0x4f,1},{"PageUp",0x49,1},{"PageDown",0x51,1},
 {"ShiftLeft",0x2a,0},{"ShiftRight",0x36,0},{"ControlLeft",0x1d,0},{"ControlRight",0x1d,1},{"AltLeft",0x38,0},{"AltRight",0x38,1},{"MetaLeft",0x5b,1},{"MetaRight",0x5c,1},{"Minus",0x0c,0},{"Equal",0x0d,0},{"BracketLeft",0x1a,0},{"BracketRight",0x1b,0},{"Backslash",0x2b,0},{"Semicolon",0x27,0},{"Quote",0x28,0},{"Comma",0x33,0},{"Period",0x34,0},{"Slash",0x35,0},{"Backquote",0x29,0},
 {"IntlBackslash",0x56,0},{"F1",0x3b,0},{"F2",0x3c,0},{"F3",0x3d,0},{"F4",0x3e,0},{"F5",0x3f,0},{"F6",0x40,0},{"F7",0x41,0},{"F8",0x42,0},{"F9",0x43,0},{"F10",0x44,0},{"F11",0x57,0},{"F12",0x58,0},{"Numpad0",0x52,0},{"Numpad1",0x4f,0},{"Numpad2",0x50,0},{"Numpad3",0x51,0},{"Numpad4",0x4b,0},{"Numpad5",0x4c,0},{"Numpad6",0x4d,0},{"Numpad7",0x47,0},{"Numpad8",0x48,0},{"Numpad9",0x49,0},{"NumpadDecimal",0x53,0},{"NumpadMultiply",0x37,0},{"NumpadAdd",0x4e,0},{"NumpadSubtract",0x4a,0},{"NumpadDivide",0x35,1},{"NumpadEnter",0x1c,1},{"NumpadEqual",0x59,0}
};
#define KEY_COUNT (sizeof(keys)/sizeof(keys[0]))
typedef struct {CRITICAL_SECTION lock;HANDLE available;ConnectInput events[64];ULONGLONG received[64];unsigned head,count;int failed,eof;LONG stopped;} Queue;
static Queue queue;
static int interactiveDesktop(void){HDESK desktop=OpenInputDesktop(0,FALSE,DESKTOP_READOBJECTS);if(!desktop)return 0;WCHAR name[128];DWORD needed=0;int okay=GetUserObjectInformationW(desktop,UOI_NAME,name,sizeof(name),&needed)&&!lstrcmpiW(name,L"Default");CloseDesktop(desktop);return okay;}
static DWORD WINAPI readInputs(void *unused){
 (void)unused;HANDLE input=GetStdHandle(STD_INPUT_HANDLE);char line[514];size_t length=0;
 while(!InterlockedCompareExchange(&queue.stopped,0,0)){char chunk[256];DWORD count=0;if(!ReadFile(input,chunk,sizeof(chunk),&count,NULL)||!count)break;
  for(DWORD i=0;i<count;i++){if(chunk[i]=='\n'){
    line[length]=0;ConnectInput event;int valid=connect_parse(line,&event);length=0;
    EnterCriticalSection(&queue.lock);if(!valid||queue.count==64)queue.failed=1;else{unsigned slot=(queue.head+queue.count)%64;queue.events[slot]=event;queue.received[slot]=GetTickCount64();queue.count++;}LeaveCriticalSection(&queue.lock);SetEvent(queue.available);if(!valid)return 0;
   }else{if(length>=512){EnterCriticalSection(&queue.lock);queue.failed=1;LeaveCriticalSection(&queue.lock);SetEvent(queue.available);return 0;}line[length++]=chunk[i];}
  }
 }
 EnterCriticalSection(&queue.lock);queue.eof=1;LeaveCriticalSection(&queue.lock);SetEvent(queue.available);return 0;
}
static int keyInput(unsigned index,int down){INPUT input={0};input.type=INPUT_KEYBOARD;input.ki.wScan=keys[index].scan;input.ki.dwFlags=KEYEVENTF_SCANCODE|(keys[index].extended?KEYEVENTF_EXTENDEDKEY:0)|(down?0:KEYEVENTF_KEYUP);return SendInput(1,&input,sizeof(input))==1;}
static int buttonInput(int button,int down){static const DWORD pressed[]={MOUSEEVENTF_LEFTDOWN,MOUSEEVENTF_MIDDLEDOWN,MOUSEEVENTF_RIGHTDOWN};static const DWORD released[]={MOUSEEVENTF_LEFTUP,MOUSEEVENTF_MIDDLEUP,MOUSEEVENTF_RIGHTUP};INPUT input={0};input.type=INPUT_MOUSE;input.mi.dwFlags=down?pressed[button]:released[button];return SendInput(1,&input,sizeof(input))==1;}
int main(int argc,char **argv){
 if(argc==2&&!strcmp(argv[1],"--probe")){printf("{\"available\":%s}\n",interactiveDesktop()?"true":"false");return 0;}
 if(argc!=5)return 2;double bounds[4];for(int i=0;i<4;i++){char *end;bounds[i]=strtod(argv[i+1],&end);if(*end||!isfinite(bounds[i]))return 2;}
 if(bounds[2]<1||bounds[3]<1||bounds[2]>32768||bounds[3]>32768||!interactiveDesktop())return 3;
 int desktopX=GetSystemMetrics(SM_XVIRTUALSCREEN),desktopY=GetSystemMetrics(SM_YVIRTUALSCREEN),desktopW=GetSystemMetrics(SM_CXVIRTUALSCREEN),desktopH=GetSystemMetrics(SM_CYVIRTUALSCREEN);long check;
 if(!connect_absolute(0,bounds[0],bounds[2],desktopX,desktopW,&check)||!connect_absolute(1,bounds[0],bounds[2],desktopX,desktopW,&check)||!connect_absolute(0,bounds[1],bounds[3],desktopY,desktopH,&check)||!connect_absolute(1,bounds[1],bounds[3],desktopY,desktopH,&check))return 3;
 InitializeCriticalSection(&queue.lock);queue.available=CreateEventW(NULL,FALSE,FALSE,NULL);if(!queue.available)return 4;
 HANDLE reader=CreateThread(NULL,0,readInputs,NULL,0,NULL);if(!reader){CloseHandle(queue.available);DeleteCriticalSection(&queue.lock);return 4;}
 int pressedKeys[KEY_COUNT]={0},pressedButtons[3]={0},failed=0,done=0;ULONGLONG last=GetTickCount64();
 printf("{\"ready\":true}\n");fflush(stdout);
 while(!done&&GetTickCount64()-last<2000){WaitForSingleObject(queue.available,100);
  if(!interactiveDesktop()||GetSystemMetrics(SM_XVIRTUALSCREEN)!=desktopX||GetSystemMetrics(SM_YVIRTUALSCREEN)!=desktopY||GetSystemMetrics(SM_CXVIRTUALSCREEN)!=desktopW||GetSystemMetrics(SM_CYVIRTUALSCREEN)!=desktopH){failed=7;break;}
  for(;;){ConnectInput event;ULONGLONG received=0;EnterCriticalSection(&queue.lock);int abort=queue.failed||queue.eof;int present=queue.count>0;if(present){event=queue.events[queue.head];received=queue.received[queue.head];queue.head=(queue.head+1)%64;queue.count--;}LeaveCriticalSection(&queue.lock);
   if(abort){done=1;break;}if(!present)break;ULONGLONG age=GetTickCount64()-received;if(age>2000){done=1;failed=6;break;}last=GetTickCount64();
   if(event.kind==CONNECT_STOP){done=1;break;}if(event.kind==CONNECT_HEARTBEAT)continue;
   // A busy computer may deliver late: never act on an old press or movement,
   // but always honour a release of something this helper holds.
   if(age>400){
    if(event.kind==CONNECT_KEY&&!event.down){unsigned held=0;while(held<KEY_COUNT&&strcmp(event.code,keys[held].name))held++;if(held==KEY_COUNT||!pressedKeys[held])continue;}
    else if(!(event.kind==CONNECT_POINTER&&!strcmp(event.action,"up")&&pressedButtons[event.button]))continue;
   }
   int okay=1;
   if(event.kind==CONNECT_POINTER){long x,y;if(!connect_absolute(event.x,bounds[0],bounds[2],desktopX,desktopW,&x)||!connect_absolute(event.y,bounds[1],bounds[3],desktopY,desktopH,&y)){okay=0;}else{INPUT input={0};input.type=INPUT_MOUSE;input.mi.dx=x;input.mi.dy=y;input.mi.dwFlags=MOUSEEVENTF_MOVE|MOUSEEVENTF_ABSOLUTE|MOUSEEVENTF_VIRTUALDESK;okay=SendInput(1,&input,sizeof(input))==1;if(okay&&strcmp(event.action,"move")){int down=!strcmp(event.action,"down");okay=buttonInput(event.button,down);if(okay)pressedButtons[event.button]=down;}}}
   else if(event.kind==CONNECT_KEY){unsigned index=0;while(index<KEY_COUNT&&strcmp(event.code,keys[index].name))index++;okay=index<KEY_COUNT&&keyInput(index,event.down);if(okay)pressedKeys[index]=event.down;}
   else if(event.kind==CONNECT_WHEEL){if(event.dy){INPUT input={0};input.type=INPUT_MOUSE;input.mi.dwFlags=MOUSEEVENTF_WHEEL;input.mi.mouseData=(DWORD)(LONG)-event.dy;okay=SendInput(1,&input,sizeof(input))==1;}if(okay&&event.dx){INPUT input={0};input.type=INPUT_MOUSE;input.mi.dwFlags=MOUSEEVENTF_HWHEEL;input.mi.mouseData=(DWORD)(LONG)event.dx;okay=SendInput(1,&input,sizeof(input))==1;}}
   if(!okay){done=1;failed=5;break;}
  }
 }
 // Release only inputs introduced by this helper; never elevate or switch desktop.
 for(unsigned i=0;i<KEY_COUNT;i++)if(pressedKeys[i])keyInput(i,0);for(int i=0;i<3;i++)if(pressedButtons[i])buttonInput(i,0);
 InterlockedExchange(&queue.stopped,1);CancelSynchronousIo(reader);if(WaitForSingleObject(reader,1000)==WAIT_OBJECT_0){CloseHandle(reader);CloseHandle(queue.available);DeleteCriticalSection(&queue.lock);}return failed;
}
