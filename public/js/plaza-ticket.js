import {T1_CINEMA_ID} from './t1-cinema.js';

export const TICKET_BOARD_WIDTH=900,TICKET_BOARD_HEIGHT=430;
export const TICKET_BOARD_WORLD_WIDTH=4.35,TICKET_BOARD_WORLD_HEIGHT=2.08;

const FIRST_ROW=104,MAX_VISIBLE_ROWS=5;

export function ticketBoardCards(rooms){
  const visible=rooms.slice(0,MAX_VISIBLE_ROWS),compact=visible.length>3;
  // Leave the text above the projecting counter ledge in the compact layout.
  const bottom=compact?40:0;
  const stride=Math.floor((TICKET_BOARD_HEIGHT-FIRST_ROW-bottom)/Math.max(3,visible.length));
  return visible.map((room,i)=>({
    room,x:28,y:FIRST_ROW+i*stride,width:844,height:stride-(compact?8:20)
  }));
}

export function drawPlazaTicketBoard(canvas,rooms,font){
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#081827';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#68e4ff';ctx.fillRect(0,0,canvas.width,12);
  ctx.fillStyle='#ecf8ff';ctx.font='800 38px '+font;
  ctx.fillText('TÌNH TRẠNG CHỖ NGỒI',36,66);
  if(!rooms.length){
    ctx.fillStyle='#a8c2d6';ctx.font='26px '+font;
    ctx.fillText('Chưa có thông tin phòng chiếu.',36,112);
    return;
  }
  const cards=ticketBoardCards(rooms),compact=cards.length>3;
  for(const {room,x,y,width,height} of cards){
    const closed=room.open===false,full=!room.available&&!closed;
    ctx.fillStyle=room.id===T1_CINEMA_ID?'#32172a':'#132d43';
    ctx.fillRect(x,y,width,height);
    ctx.fillStyle='#e8f5ff';ctx.font=(compact?'700 25px ':'700 28px ')+font;
    ctx.fillText(room.name,50,y+(compact?27:34));
    ctx.fillStyle=closed||full?'#ff8585':'#a8c2d6';ctx.font='22px '+font;
    ctx.fillText(room.occupiedSeats+'/'+room.totalSeats+' ghế đã chọn · '+room.availableSeats+' còn trống',50,y+(compact?54:66));
    ctx.fillStyle=closed||full?'#ff7777':'#85efb0';ctx.font='800 22px '+font;
    ctx.textAlign='right';ctx.fillText(closed?'ĐANG ẨN':full?'HẾT CHỖ':'CÒN CHỖ',842,y+(compact?42:48));
    ctx.textAlign='left';
  }
  if(rooms.length>cards.length){
    ctx.fillStyle='#a8c2d6';ctx.font='18px '+font;
    ctx.textAlign='right';ctx.fillText('Xem thêm '+(rooms.length-cards.length)+' rạp · Chọn rạp',842,66);
    ctx.textAlign='left';
  }
}

