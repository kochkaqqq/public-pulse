namespace Application.Interfaces;

public interface IAccountSessionRevoker
{
    void Disconnect(int adminId);
}
